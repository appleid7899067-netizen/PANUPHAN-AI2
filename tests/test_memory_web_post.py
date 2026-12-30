"""POST /api/memory: remember/search/save delegate to MemoryService.dispatch."""

import json

import pytest

from channel.web.api import memory as api


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    (tmp_path / "memory").mkdir()
    (tmp_path / "memory" / "2026-12-20.md").write_text(
        "# 2026-12-20\n- กาแฟร้านโปรด\n", encoding="utf-8"
    )
    monkeypatch.setattr(api, "_require_auth", lambda: None)
    monkeypatch.setattr(api, "_request_agent_id", lambda body: "")
    monkeypatch.setattr(api, "_get_workspace_root", lambda **kw: str(tmp_path))
    monkeypatch.setattr(api.web, "header", lambda *a, **kw: None)
    return tmp_path


def _post(monkeypatch, body):
    raw = body if isinstance(body, bytes) else json.dumps(body).encode()
    monkeypatch.setattr(api.web, "data", lambda: raw)
    return json.loads(api.MemoryHandler().POST())


def test_post_remember_appends_and_reports_success(workspace, monkeypatch):
    result = _post(
        monkeypatch, {"action": "remember", "text": "จำไว้ว่าชอบกาแฟเย็น"}
    )
    assert result["status"] == "success"
    assert result["pinned"] is False
    assert "กาแฟเย็น" in result["line"]
    daily = (workspace / "memory" / result["filename"]).read_text(encoding="utf-8")
    assert "กาแฟเย็น" in daily


def test_post_search_returns_ranked_results(workspace, monkeypatch):
    result = _post(monkeypatch, {"action": "search", "query": "กาแฟ"})
    assert result["status"] == "success"
    assert result["total"] == 1
    assert result["results"][0]["filename"] == "2026-12-20.md"


def test_post_save_with_stale_revision_is_an_error(workspace, monkeypatch):
    result = _post(
        monkeypatch,
        {
            "action": "save",
            "filename": "2026-12-20.md",
            "content": "overwritten\n",
            "base_revision": "0" * 64,
        },
    )
    assert result["status"] == "error"
    assert result["code"] == 409
    assert "กาแฟร้านโปรด" in (
        workspace / "memory" / "2026-12-20.md"
    ).read_text(encoding="utf-8")


@pytest.mark.parametrize(
    "body",
    [
        {"action": "explode"},
        {"action": "remember", "text": "  "},
        b"not json",
        b"[1, 2]",
    ],
)
def test_post_rejects_unknown_actions_and_bad_bodies(workspace, monkeypatch, body):
    result = _post(monkeypatch, body)
    assert result["status"] == "error"
