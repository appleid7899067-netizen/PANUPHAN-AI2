"""MemoryService write loop: manual remember, ranked search, revision-guarded save."""

import hashlib
import re

import pytest

from agent.memory.service import (
    MAX_REMEMBER_CHARS,
    MemoryConflictError,
    MemoryService,
    MemoryValidationError,
)


@pytest.fixture
def service(tmp_path):
    (tmp_path / "memory").mkdir()
    return MemoryService(str(tmp_path))


def _daily_files(service):
    import os

    return sorted(
        name
        for name in os.listdir(service.memory_dir)
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}\.md", name)
    )


# ----------------------------------------------------------------------
# remember
# ----------------------------------------------------------------------
def test_remember_appends_one_line_to_today_daily_file(service, tmp_path):
    result = service.remember("  ชอบใช้   tailwind\nกับภาษาไทย  ")
    assert result["pinned"] is False
    assert result["category"] == "memory"
    assert _daily_files(service) == [result["filename"]]
    content = (tmp_path / "memory" / result["filename"]).read_text(encoding="utf-8")
    # Whitespace collapsed to a single bullet line; header written once.
    assert result["line"] == content.strip().splitlines()[-1]
    assert "ชอบใช้ tailwind กับภาษาไทย" in result["line"]
    assert re.search(r"^- \[\d{2}:\d{2}\] ", result["line"])
    assert result["revision"] == hashlib.sha256(content.encode("utf-8")).hexdigest()


def test_remember_twice_appends_without_duplicate_header(service):
    first = service.remember("note one")
    service.remember("note two")
    content = service.get_content(first["filename"])["content"]
    assert content.count("# ") == 1
    assert "note one" in content and "note two" in content


def test_remember_pinned_writes_to_global_memory_file(service, tmp_path):
    result = service.remember("พรีเฟอเรนซ์หลัก", pinned=True)
    assert result["filename"] == "MEMORY.md"
    assert result["pinned"] is True
    assert "พรีเฟอเรนซ์หลัก" in (tmp_path / "MEMORY.md").read_text(encoding="utf-8")


@pytest.mark.parametrize("text", ["", "   ", None, 42, "x" * (MAX_REMEMBER_CHARS + 1)])
def test_remember_rejects_empty_nonstring_and_overlong(service, text):
    with pytest.raises(MemoryValidationError):
        service.remember(text)
    assert _daily_files(service) == []


def test_dispatch_remember_validation_is_400_not_403(service):
    result = service.dispatch("remember", {"text": "  "})
    assert result["code"] == 400
    assert result["payload"] is None
    ok = service.dispatch("remember", {"text": "จำอันนี้", "pinned": True})
    assert ok["code"] == 200
    assert ok["payload"]["filename"] == "MEMORY.md"


# ----------------------------------------------------------------------
# search
# ----------------------------------------------------------------------
@pytest.fixture
def searchable(service, tmp_path):
    (tmp_path / "MEMORY.md").write_text(
        "# MEMORY.md\n- ผู้ใช้ชอบกาแฟ\n", encoding="utf-8"
    )
    (tmp_path / "memory" / "2026-12-20.md").write_text(
        "# 2026-12-20\n- กาแฟร้านโปรดอยู่ปากซอย\n- กาแฟแก้วนี้เด็ด\n",
        encoding="utf-8",
    )
    (tmp_path / "memory" / "2026-12-21.md").write_text(
        "# 2026-12-21\n- วันนี้ดื่มกาแฟครั้งเดียว\n", encoding="utf-8"
    )
    (tmp_path / "memory" / "2026-12-22.md").write_text(
        "# 2026-12-22\n- ไม่มีคำนี้เลย\n", encoding="utf-8"
    )
    return service


def test_search_ranks_more_occurrences_first_and_thai_substring(searchable):
    result = searchable.search("กาแฟ")
    assert result["total"] == 3
    assert result["results"][0]["filename"] == "2026-12-20.md"
    assert "กาแฟ" in result["results"][0]["snippet"]


def test_search_results_round_trip_through_get_content(searchable, tmp_path):
    hit = searchable.search("กาแฟร้านโปรด")["results"][0]
    assert hit["category"] == "memory"
    content = searchable.get_content(hit["filename"], category=hit["category"])
    assert "กาแฟร้านโปรด" in content["content"]
    assert content["rel_path"] == "memory/2026-12-20.md"


def test_search_clamps_limit_and_rejects_empty_query(searchable):
    assert len(searchable.search("กาแฟ", limit=1000)["results"]) == 3
    assert len(searchable.search("กาแฟ", limit=1)["results"]) == 1
    with pytest.raises(MemoryValidationError):
        searchable.search("   ")
    assert searchable.dispatch("search", {"query": ""})["code"] == 400
    assert searchable.dispatch("search", {"query": "กาแฟ", "limit": "x"})["code"] == 400


def test_search_finds_dream_files_with_their_category(service, tmp_path):
    dreams = tmp_path / "memory" / "dreams"
    dreams.mkdir()
    (dreams / "2026-12-20.md").write_text("ฝันถึง Riverdale\n", encoding="utf-8")
    hit = service.search("Riverdale")["results"][0]
    assert hit["category"] == "dream"
    assert "Riverdale" in service.get_content(
        hit["filename"], category=hit["category"]
    )["content"]


# ----------------------------------------------------------------------
# save (revision-guarded whole-file replace)
# ----------------------------------------------------------------------
def test_save_creates_then_replaces_with_matching_revision(service, tmp_path):
    created = service.save_content("2026-12-23.md", "# 2026-12-23\n- a\n")
    assert created["rel_path"] == "memory/2026-12-23.md"
    replaced = service.save_content(
        "2026-12-23.md", "# 2026-12-23\n- b\n", base_revision=created["revision"]
    )
    assert replaced["revision"] != created["revision"]
    content = service.get_content("2026-12-23.md")
    assert "- b" in content["content"]
    assert content["revision"] == replaced["revision"]


def test_save_with_stale_revision_conflicts_and_keeps_file(service, tmp_path):
    service.save_content("2026-12-23.md", "v1\n")
    stale = hashlib.sha256(b"not-the-current-content").hexdigest()
    with pytest.raises(MemoryConflictError):
        service.save_content("2026-12-23.md", "v2\n", base_revision=stale)
    assert (tmp_path / "memory" / "2026-12-23.md").read_text(encoding="utf-8") == "v1\n"
    result = service.dispatch(
        "save",
        {"filename": "2026-12-23.md", "content": "v2\n", "base_revision": stale},
    )
    assert result["code"] == 409


def test_save_rejects_traversal_and_oversized_content(service):
    with pytest.raises(ValueError):
        service.save_content("../evil.md", "x\n")
    assert service.dispatch("save", {"filename": "../evil.md", "content": "x"})["code"] == 403
    with pytest.raises(MemoryValidationError):
        service.save_content("big.md", "x" * (512 * 1024 + 1))
    assert service.dispatch("save", {"filename": "big.md"})["code"] == 400


def test_get_content_reports_revision_of_current_bytes(service, tmp_path):
    (tmp_path / "MEMORY.md").write_text("hello\n", encoding="utf-8")
    content = service.get_content("MEMORY.md")
    assert content["revision"] == hashlib.sha256(b"hello\n").hexdigest()
