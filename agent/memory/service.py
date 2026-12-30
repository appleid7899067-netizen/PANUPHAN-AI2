"""
Memory service for handling memory operations via cloud protocol.

Provides a unified interface for listing, reading, searching, writing
and remembering memory files, callable from the cloud client (LinkAI),
the web console, or a future mobile/web client.

The loop this closes: ``remember`` (manual capture, appended to today's
daily file or pinned into MEMORY.md) -> ``search`` (ranked text search)
-> ``content``/``save_content`` (read/edit with a revision guard).
Automatic capture already lives in ``agent.memory.summarizer`` (nightly
dream/daily flush); this service is the explicit, user-driven counterpart
operating on the same plain-markdown files.

Memory file layout (under workspace_root):
    MEMORY.md               -> type: global
    memory/2026-02-20.md    -> type: daily
"""

import hashlib
import os
from datetime import datetime
from typing import List, Optional

from agent.memory.conversation_store import page_window
from common.log import logger

# Bounds for the write actions. A remember note is one line a human typed;
# a whole-file save is a memory file the agent itself maintains, which can
# be long but never legitimately huge. Anything past these is a client bug
# or abuse, and is refused before touching disk.
MAX_REMEMBER_CHARS = 4000
MAX_SAVE_BYTES = 512 * 1024
MAX_SEARCH_RESULTS = 50
# Files larger than this are skipped by search rather than loaded whole.
MAX_SEARCH_FILE_BYTES = 1024 * 1024


class MemoryValidationError(ValueError):
    """Caller supplied an invalid value (as opposed to a bad filename)."""


class MemoryConflictError(Exception):
    """The file changed since the caller read it (stale base revision)."""


class MemoryService:
    """
    High-level service for memory file queries.
    Operates directly on the filesystem — no MemoryManager dependency.
    """

    def __init__(self, workspace_root: str):
        """
        :param workspace_root: Workspace root directory (e.g. ~/cow)
        """
        self.workspace_root = workspace_root
        self.memory_dir = os.path.join(workspace_root, "memory")

    # ------------------------------------------------------------------
    # list — paginated file metadata
    # ------------------------------------------------------------------
    def list_files(self, page: int = 1, page_size: int = 20, category: str = "memory") -> dict:
        """
        List memory, dream, or evolution files with metadata (without content).

        Args:
            category: ``"memory"`` (default) — MEMORY.md + daily files;
                      ``"dream"``     — dream diary files from memory/dreams/;
                      ``"evolution"`` — self-evolution logs from memory/evolution/
                                        merged with the nightly dream diaries, so
                                        one tab shows everything the agent learned.

        ``page`` and ``page_size`` are clamped by ``page_window``.
        """
        page, page_size = page_window(page, page_size, 20)

        if category == "evolution":
            files = self._list_evolution_files()
        elif category == "dream":
            files = self._list_dream_files()
        else:
            files = self._list_memory_files()

        total = len(files)
        start = (page - 1) * page_size
        end = start + page_size

        return {
            "page": page,
            "page_size": page_size,
            "total": total,
            "list": files[start:end],
        }

    def _list_memory_files(self) -> List[dict]:
        """MEMORY.md + memory/*.md (newest first)."""
        files: List[dict] = []

        global_path = os.path.join(self.workspace_root, "MEMORY.md")
        if os.path.isfile(global_path):
            files.append(self._file_info(global_path, "MEMORY.md", "global"))

        if os.path.isdir(self.memory_dir):
            daily_files = []
            for name in os.listdir(self.memory_dir):
                full = os.path.join(self.memory_dir, name)
                if os.path.isfile(full) and name.endswith(".md"):
                    daily_files.append((name, full))
            daily_files.sort(key=lambda x: x[0], reverse=True)
            for name, full in daily_files:
                files.append(self._file_info(full, name, "daily"))

        return files

    def _list_dream_files(self) -> List[dict]:
        """memory/dreams/*.md (newest first)."""
        files: List[dict] = []
        dreams_dir = os.path.join(self.memory_dir, "dreams")

        if os.path.isdir(dreams_dir):
            entries = []
            for name in os.listdir(dreams_dir):
                full = os.path.join(dreams_dir, name)
                if os.path.isfile(full) and name.endswith(".md"):
                    entries.append((name, full))
            entries.sort(key=lambda x: x[0], reverse=True)
            for name, full in entries:
                files.append(self._file_info(full, name, "dream"))

        return files

    def _list_evolution_files(self) -> List[dict]:
        """Self-evolution logs (memory/evolution/*.md) merged with the nightly
        dream diaries (memory/dreams/*.md), newest first.

        Both are surfaced under the unified "Self-Evolution" tab. A file's
        ``type`` records its origin so the reader can resolve the right dir.
        """
        files: List[dict] = []
        for sub, ftype in (("evolution", "evolution"), ("dreams", "dream")):
            sub_dir = os.path.join(self.memory_dir, sub)
            if not os.path.isdir(sub_dir):
                continue
            for name in os.listdir(sub_dir):
                full = os.path.join(sub_dir, name)
                if os.path.isfile(full) and name.endswith(".md"):
                    files.append(self._file_info(full, name, ftype))
        # Sort newest first by filename (date-named); ties favor evolution.
        files.sort(key=lambda f: (f["filename"], f["type"] == "evolution"), reverse=True)
        return files

    # ------------------------------------------------------------------
    # content — read a single file
    # ------------------------------------------------------------------
    def get_content(self, filename: str, category: str = "memory") -> dict:
        """
        Read the full content of a memory or dream file.

        :param filename: File name, e.g. ``MEMORY.md``, ``2026-02-20.md``
        :param category: ``"memory"``, ``"dream"`` or ``"evolution"``
        :return: dict with ``filename``, ``rel_path`` and ``content``
        :raises FileNotFoundError: if the file does not exist
        """
        path = self._resolve_path(filename, category)
        if not os.path.isfile(path):
            raise FileNotFoundError(f"Memory file not found: {filename}")

        with open(path, "r", encoding="utf-8") as f:
            content = f.read()

        return {
            "filename": filename,
            # Where this file sits under the workspace root. A caller that wants
            # to edit it can then address it through the workspace file API
            # instead of re-deriving the layout from filename plus category.
            "rel_path": self._to_rel(path),
            "content": content,
            # Content hash a saver passes back as ``base_revision`` so a file
            # rewritten since this read answers 409 instead of being clobbered.
            "revision": hashlib.sha256(content.encode("utf-8")).hexdigest(),
        }

    # ------------------------------------------------------------------
    # remember — append one manual note (daily file, or pinned global)
    # ------------------------------------------------------------------
    def remember(self, text: str, pinned: bool = False) -> dict:
        """
        Append a single-line note the user explicitly asked to keep.

        Unpinned notes land in today's daily file (``memory/YYYY-MM-DD.md``,
        dated in the configured workspace timezone — the same clock the
        nightly summarizer uses, so manual and automatic notes share a
        diary). Pinned notes land in ``MEMORY.md``, the global file loaded
        into every future conversation.

        :param text: note text; whitespace-normalized to one line
        :param pinned: append to MEMORY.md instead of the daily file
        :return: dict with ``filename``, ``rel_path``, ``category``,
                 ``pinned``, the appended ``line`` and the new ``revision``
        :raises MemoryValidationError: empty or over-long text
        """
        if not isinstance(text, str):
            raise MemoryValidationError("text must be a string")
        # One bullet = one line. Collapsing every whitespace run keeps a
        # pasted multi-line note from breaking the list format the daily
        # files (and their summarizer) already use.
        note = " ".join(text.split())
        if not note:
            raise MemoryValidationError("text is required")
        if len(note) > MAX_REMEMBER_CHARS:
            raise MemoryValidationError(
                f"text exceeds {MAX_REMEMBER_CHARS} characters"
            )

        try:
            from common.timezone import now_in_timezone

            now = now_in_timezone()
        except Exception:
            now = datetime.now().astimezone()

        if pinned:
            filename = "MEMORY.md"
            header = "# MEMORY.md - Long-term memory\n"
        else:
            filename = f"{now:%Y-%m-%d}.md"
            header = f"# {now:%Y-%m-%d}\n"
        line = f"- [{now:%H:%M}] {note}"

        path = self._resolve_path(filename, category="memory")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if os.path.isfile(path):
            with open(path, "r", encoding="utf-8") as f:
                content = f.read()
        else:
            content = header
        if content and not content.endswith("\n"):
            content += "\n"
        content += line + "\n"

        from common.atomic_write import write_text_atomic

        write_text_atomic(path, content)
        return {
            "filename": filename,
            "rel_path": self._to_rel(path),
            "category": "memory",
            "pinned": bool(pinned),
            "line": line,
            "revision": hashlib.sha256(content.encode("utf-8")).hexdigest(),
        }

    # ------------------------------------------------------------------
    # search — ranked text search over the memory markdown files
    # ------------------------------------------------------------------
    def search(self, query: str, limit: int = 20) -> dict:
        """
        Search MEMORY.md and every markdown file under ``memory/``.

        Deterministic text scoring (no embedding dependency): the whole
        phrase counts triple, each whitespace term counts its occurrences
        (capped per file so one huge file cannot bury the rest), and a
        filename hit boosts. Thai/CJK queries work as substrings — there
        is no word segmentation to depend on.

        :param query: phrase and/or terms to look for
        :param limit: max results, clamped to 1..MAX_SEARCH_RESULTS
        :return: dict with ``query``, ``total`` and ranked ``results``
                 (filename/category/snippet/score/updated_at per result;
                 filename+category round-trip through ``get_content``)
        :raises MemoryValidationError: empty query
        """
        if not isinstance(query, str) or not query.strip():
            raise MemoryValidationError("query is required")
        try:
            limit = int(limit)
        except (TypeError, ValueError):
            raise MemoryValidationError("limit must be an integer")
        limit = max(1, min(limit, MAX_SEARCH_RESULTS))

        phrase = query.strip().lower()
        terms = [t for t in phrase.split() if t]
        results = []
        for path, filename, category, ftype in self._searchable_files():
            try:
                if os.path.getsize(path) > MAX_SEARCH_FILE_BYTES:
                    continue
                with open(path, "r", encoding="utf-8", errors="replace") as f:
                    content = f.read()
            except OSError:
                continue
            lowered = content.lower()
            score = 3 * lowered.count(phrase) if phrase else 0
            for term in terms:
                score += min(lowered.count(term), 20)
            lowered_name = filename.lower()
            score += 5 * sum(1 for term in terms if term in lowered_name)
            if score <= 0:
                continue
            results.append(
                {
                    "filename": filename,
                    "rel_path": self._to_rel(path),
                    "category": category,
                    "type": ftype,
                    "score": score,
                    "snippet": self._snippet(content, phrase, terms),
                    "updated_at": datetime.fromtimestamp(
                        os.path.getmtime(path)
                    ).strftime("%Y-%m-%d %H:%M:%S"),
                    "_mtime": os.path.getmtime(path),
                }
            )

        results.sort(key=lambda r: (-r["score"], -r["_mtime"]))
        for r in results:
            del r["_mtime"]
        return {
            "query": query.strip(),
            "total": len(results),
            "results": results[:limit],
        }

    @staticmethod
    def _snippet(content: str, phrase: str, terms: List[str]) -> str:
        """A window of content around the first match, whitespace-collapsed."""
        lowered = content.lower()
        idx = lowered.find(phrase) if phrase else -1
        if idx < 0:
            for term in terms:
                idx = lowered.find(term)
                if idx >= 0:
                    break
        if idx < 0:
            idx = 0
        start = max(0, idx - 80)
        end = min(len(content), idx + 160)
        snippet = " ".join(content[start:end].split())
        if start > 0:
            snippet = "…" + snippet
        if end < len(content):
            snippet += "…"
        return snippet

    def _searchable_files(self):
        """(path, api filename, category, type) for every memory markdown file."""
        global_path = os.path.join(self.workspace_root, "MEMORY.md")
        if os.path.isfile(global_path):
            yield global_path, "MEMORY.md", "memory", "global"
        if not os.path.isdir(self.memory_dir):
            return
        for dirpath, _dirnames, filenames in os.walk(self.memory_dir):
            for name in sorted(filenames):
                if not name.endswith(".md"):
                    continue
                full = os.path.join(dirpath, name)
                rel = os.path.relpath(full, self.memory_dir).replace(os.sep, "/")
                first = rel.split("/", 1)[0]
                if first == "dreams":
                    yield full, rel[len("dreams/"):], "dream", "dream"
                elif first == "evolution":
                    yield full, rel[len("evolution/"):], "evolution", "evolution"
                else:
                    yield full, rel, "memory", "daily"

    # ------------------------------------------------------------------
    # save — replace a whole file, guarded by the revision the caller read
    # ------------------------------------------------------------------
    def save_content(
        self,
        filename: str,
        content: str,
        category: str = "memory",
        base_revision: Optional[str] = None,
    ) -> dict:
        """
        Replace a memory file's whole content.

        :param filename: as for ``get_content``
        :param content: new file content (may be empty)
        :param category: ``"memory"`` | ``"dream"`` | ``"evolution"``
        :param base_revision: revision returned by ``get_content``; when
            given and the file has since changed, raises
            ``MemoryConflictError`` instead of overwriting. ``None`` skips
            the check (create, or unconditional replace).
        :return: dict with ``filename``, ``rel_path``, ``size``, ``revision``
        :raises MemoryValidationError: non-string or oversized content
        :raises MemoryConflictError: stale ``base_revision``
        """
        if not isinstance(content, str):
            raise MemoryValidationError("content must be a string")
        if len(content.encode("utf-8")) > MAX_SAVE_BYTES:
            raise MemoryValidationError(
                f"content exceeds {MAX_SAVE_BYTES} bytes"
            )

        path = self._resolve_path(filename, category)
        if base_revision is not None and os.path.isfile(path):
            with open(path, "r", encoding="utf-8") as f:
                current = f.read()
            current_revision = hashlib.sha256(
                current.encode("utf-8")
            ).hexdigest()
            if current_revision != base_revision:
                raise MemoryConflictError(
                    "memory file changed since it was read"
                )

        os.makedirs(os.path.dirname(path), exist_ok=True)
        from common.atomic_write import write_text_atomic

        write_text_atomic(path, content)
        return {
            "filename": filename,
            "rel_path": self._to_rel(path),
            "size": len(content.encode("utf-8")),
            "revision": hashlib.sha256(content.encode("utf-8")).hexdigest(),
        }

    # ------------------------------------------------------------------
    # dispatch — single entry point for protocol messages
    # ------------------------------------------------------------------
    def dispatch(self, action: str, payload: Optional[dict] = None) -> dict:
        """
        Dispatch a memory management action.

        :param action: ``list``, ``content``, ``remember``, ``search`` or ``save``
        :param payload: action-specific payload (supports ``category``: ``"memory"`` | ``"dream"`` | ``"evolution"``;
                        ``remember`` takes ``text``/``pinned``, ``search`` takes
                        ``query``/``limit``, ``save`` takes ``filename``/
                        ``content``/``base_revision``)
        :return: protocol-compatible response dict
        """
        payload = payload or {}
        try:
            if action == "list":
                page = payload.get("page", 1)
                page_size = payload.get("page_size", 20)
                category = payload.get("category", "memory")
                # They may arrive as strings; a non-numeric value is a 400.
                try:
                    page = int(page)
                    page_size = int(page_size)
                except (TypeError, ValueError):
                    return {
                        "action": action,
                        "code": 400,
                        "message": "page and page_size must be integers",
                        "payload": None,
                    }
                result_payload = self.list_files(page=page, page_size=page_size, category=category)
                return {"action": action, "code": 200, "message": "success", "payload": result_payload}

            elif action == "content":
                filename = payload.get("filename")
                if not filename:
                    return {"action": action, "code": 400, "message": "filename is required", "payload": None}
                category = payload.get("category", "memory")
                result_payload = self.get_content(filename, category=category)
                return {"action": action, "code": 200, "message": "success", "payload": result_payload}

            elif action == "remember":
                result_payload = self.remember(
                    payload.get("text"),
                    pinned=bool(payload.get("pinned", False)),
                )
                return {"action": action, "code": 200, "message": "success", "payload": result_payload}

            elif action == "search":
                result_payload = self.search(
                    payload.get("query"),
                    limit=payload.get("limit", 20),
                )
                return {"action": action, "code": 200, "message": "success", "payload": result_payload}

            elif action == "save":
                filename = payload.get("filename")
                if not filename:
                    return {"action": action, "code": 400, "message": "filename is required", "payload": None}
                if not isinstance(payload.get("content"), str):
                    return {"action": action, "code": 400, "message": "content is required", "payload": None}
                category = payload.get("category", "memory")
                result_payload = self.save_content(
                    filename,
                    payload["content"],
                    category=category,
                    base_revision=payload.get("base_revision", payload.get("base_hash")),
                )
                return {"action": action, "code": 200, "message": "success", "payload": result_payload}

            else:
                return {"action": action, "code": 400, "message": f"unknown action: {action}", "payload": None}

        except MemoryValidationError as e:
            return {"action": action, "code": 400, "message": str(e), "payload": None}
        except MemoryConflictError as e:
            return {"action": action, "code": 409, "message": str(e), "payload": None}
        except ValueError:
            return {"action": action, "code": 403, "message": "invalid filename", "payload": None}
        except FileNotFoundError as e:
            return {"action": action, "code": 404, "message": str(e), "payload": None}
        except Exception as e:
            logger.error(f"[MemoryService] dispatch error: action={action}, error={e}")
            return {"action": action, "code": 500, "message": str(e), "payload": None}

    # ------------------------------------------------------------------
    # internal helpers
    # ------------------------------------------------------------------
    def _resolve_path(self, filename: str, category: str = "memory") -> str:
        """
        Safely resolve a filename to its absolute path within the allowed directory.

        - ``MEMORY.md`` → ``{workspace_root}/MEMORY.md``
        - ``2026-02-20.md`` (memory) → ``{workspace_root}/memory/2026-02-20.md``
        - ``2026-02-20.md`` (dream) → ``{workspace_root}/memory/dreams/2026-02-20.md``
        - ``2026-02-20.md`` (evolution) → ``{workspace_root}/memory/evolution/2026-02-20.md``

        Raises ValueError if the resolved path escapes the allowed directory.
        """
        if filename == "MEMORY.md":
            base_dir = self.workspace_root
        elif category == "dream":
            base_dir = os.path.join(self.memory_dir, "dreams")
        elif category == "evolution":
            base_dir = os.path.join(self.memory_dir, "evolution")
        else:
            base_dir = self.memory_dir

        resolved = os.path.realpath(os.path.join(base_dir, filename))
        allowed = os.path.realpath(base_dir)

        if resolved != allowed and not resolved.startswith(allowed + os.sep):
            raise ValueError("Invalid filename: path traversal detected")

        return resolved

    def _to_rel(self, path: str) -> str:
        """Path relative to the workspace root, with forward slashes."""
        root = os.path.realpath(self.workspace_root)
        return os.path.relpath(path, root).replace(os.sep, "/")

    @staticmethod
    def _file_info(path: str, filename: str, file_type: str) -> dict:
        """Build a file metadata dict."""
        stat = os.stat(path)
        updated_at = datetime.fromtimestamp(stat.st_mtime).strftime("%Y-%m-%d %H:%M:%S")
        return {
            "filename": filename,
            "type": file_type,
            "size": stat.st_size,
            "updated_at": updated_at,
        }
