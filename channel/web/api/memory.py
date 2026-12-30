"""The memory view's endpoints: /api/memory.

Lists the Agent's memory files and serves one for the viewer. Editing them
goes through the workspace write route, which knows where system assets live.

POST /api/memory closes the write loop for the console: ``remember``
(append a manual note), ``search`` (ranked text search) and ``save``
(whole-file replace guarded by the revision ``content`` reported).
All three delegate to ``MemoryService.dispatch`` — the same entry point
the cloud protocol uses — so every client agrees on validation and codes.
"""

import json

import web

from channel.web.core._common import (
    _get_workspace_root,
    _request_agent_id,
    _require_auth,
)
from common.log import logger


class MemoryHandler:
    def GET(self):
        _require_auth()
        web.header('Content-Type', 'application/json; charset=utf-8')
        try:
            from agent.memory.service import MemoryService
            params = web.input(
                page='1', page_size='20', category='memory', agent_id=''
            )
            workspace_root = _get_workspace_root(agent_id=_request_agent_id(params))
            service = MemoryService(workspace_root)
            # `list_files` clamps both through `page_window`, which is what that
            # helper exists for (and what /api/sessions calls directly). Casting
            # here first defeated it: `?page=` or a stale bookmark raised
            # ValueError inside the handler, and the view showed the Python
            # message instead of the first page.
            result = service.list_files(
                page=params.page, page_size=params.page_size,
                category=params.category,
            )
            return json.dumps({"status": "success", **result}, ensure_ascii=False)
        except Exception as e:
            logger.error(f"[WebChannel] Memory API error: {e}")
            return json.dumps({"status": "error", "message": str(e)})

    def POST(self):
        _require_auth()
        web.header('Content-Type', 'application/json; charset=utf-8')
        try:
            from agent.memory.service import MemoryService

            try:
                body = json.loads(web.data() or b'{}')
            except (ValueError, TypeError):
                return json.dumps({"status": "error", "message": "invalid JSON body"})
            if not isinstance(body, dict):
                return json.dumps({"status": "error", "message": "invalid JSON body"})
            action = body.get("action") or ""
            if action not in ("remember", "search", "save"):
                return json.dumps({"status": "error", "message": f"unknown action: {action}"})
            workspace_root = _get_workspace_root(agent_id=_request_agent_id(body))
            service = MemoryService(workspace_root)
            payload = {
                k: v for k, v in body.items()
                if k not in ("action", "agent_id", "agent")
            }
            result = service.dispatch(action, payload)
            if result.get("code") != 200:
                return json.dumps({
                    "status": "error",
                    "code": result.get("code"),
                    "message": result.get("message") or "memory request failed",
                })
            return json.dumps(
                {"status": "success", **(result.get("payload") or {})},
                ensure_ascii=False,
            )
        except Exception as e:
            logger.error(f"[WebChannel] Memory API error: {e}")
            return json.dumps({"status": "error", "message": str(e)})


class MemoryContentHandler:
    def GET(self):
        _require_auth()
        web.header('Content-Type', 'application/json; charset=utf-8')
        try:
            from agent.memory.service import MemoryService
            params = web.input(filename='', category='memory', agent_id='')
            if not params.filename:
                return json.dumps({"status": "error", "message": "filename required"})
            workspace_root = _get_workspace_root(agent_id=_request_agent_id(params))
            service = MemoryService(workspace_root)
            result = service.get_content(params.filename, category=params.category)
            return json.dumps({"status": "success", **result}, ensure_ascii=False)
        except ValueError:
            return json.dumps({"status": "error", "message": "invalid filename"})
        except FileNotFoundError:
            return json.dumps({"status": "error", "message": "file not found"})
        except Exception as e:
            logger.error(f"[WebChannel] Memory content API error: {e}")
            return json.dumps({"status": "error", "message": str(e)})
