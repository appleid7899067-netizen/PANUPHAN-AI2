# Memory system

PANUPHAN AI remembers in plain markdown files — no database format to
reverse-engineer, and the same files work in every client.

## File layout (agent workspace, e.g. `~/cow`)

| File | Role |
| --- | --- |
| `MEMORY.md` | Global long-term memory, loaded into every conversation. Pinned notes land here. |
| `memory/YYYY-MM-DD.md` | Daily diary. Automatic capture (nightly summarizer / deep dream) and manual notes both append here. |
| `memory/dreams/`, `memory/evolution/` | Nightly distillation diaries and self-evolution logs. |
| `memory/long-term/index.db` | Search index (SQLite, keyword + vector) built by `MemoryManager`. |

## The loop: remember → search → read/edit

Implemented once in `agent/memory/service.py` (`MemoryService.dispatch`)
and exposed on every transport:

| Action | Payload | Notes |
| --- | --- | --- |
| `remember` | `{text, pinned?}` | Appends one normalized bullet to today's daily file (or `MEMORY.md` when pinned), atomically. `text` ≤ 4000 chars. |
| `search` | `{query, limit?}` | Ranked text search (phrase ×3, per-term counts, filename boost). Thai/CJK-safe substrings. |
| `content` | `{filename, category?}` | Reads one file; returns `revision` (SHA-256 of content). |
| `save` | `{filename, content, category?, base_revision?}` | Whole-file replace. A stale `base_revision` answers `409` instead of clobbering. ≤ 512 KB. |
| `list` | `{page, page_size, category}` | Paginated file metadata. |

Error codes: `400` validation, `403` path traversal, `404` missing file,
`409` revision conflict.

Transports:

- **Cloud protocol** — `common/cloud_client.py` delegates to
  `MemoryService.dispatch` by agent workspace.
- **Cow web console** (`channel/web/`) — `GET /api/memory` (list),
  `GET /api/memory/content`, `POST /api/memory` with
  `{"action": "remember"|"search"|"save", ...}`. The Memory view has a
  remember box and a search box on top of the file list/editor.
- **Agent tools** — `memory_search` / `memory_get` for hybrid
  (vector + keyword) recall inside conversations.

Automatic capture lives in `agent/memory/summarizer.py`: idle
conversations flush into daily files, and the nightly deep-dream pass
distills them into `MEMORY.md` + a dream diary. Manual `remember` is the
explicit counterpart on the same files.

## Web app (Agent Canvas)

`/settings/memory` (section `#memory` of the consolidated settings
screen) is the browser-local counterpart: `src/api/memory-service/`
persists the same-shaped notes under one versioned `localStorage` key
(`panuphan-memory-v1`) — the standalone/Vercel deployment has no agent
attached. Pin, search, inline edit, delete (with confirmation), and:

- **Export MEMORY.md** — downloads the agent-workspace layout
  (`# MEMORY.md` + pinned section + `# YYYY-MM-DD` daily sections).
  Drop it into `~/cow` and the agent loads it.
- **Import Markdown** — reads that layout back (bullet lines under day
  headers / the pinned section).

## Tests

- `tests/test_memory_remember_search_save.py` — service loop.
- `tests/test_memory_web_post.py` — Cow web `POST /api/memory`.
- `src/api/memory-service/memory-store.test.ts` — browser store logic.
- `src/routes/memory-settings.test.tsx` — screen behavior.
