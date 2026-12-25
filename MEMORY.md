# MEMORY.md - Long-term memory

*This is your long-term memory file. Record important events, decisions, preferences and key facts.*

---

## The owner's main project

- **NovaAgent**, published at `github.com/appleid7899067-netizen/NovaAgent` → the repo is now
  **PANUPHAN AI**: a web/Electron/Android (Capacitor) client for AI coding agents, forked from
  **OpenHands**. Goal: an **APK as light as `cow`** that connects to **any cloud**, OpenHands first.
- **Canonical repo is now `PANUPHAN-AI2`** (clone `tmp/ai2`) — owner moved all mobile work
  there. Its `mobile/` is a **React Native + Chaquopy standalone app** (`ai.panuphan.app`,
  ~65 MB arm64 APK, in-device Python cow kernel) with **Thai i18n + "PANUPHAN AI2" branding
  done**; next up: background image from device, MCP features. Skill:
  `skills/panuphan-ai2-mobile/SKILL.md`.
- A **Cow agent** = the disk/workspace the agent actually runs on. The app connects to it by
  **scanning the host's QR** or **typing its address + pairing code**. The real host protocol is
  `cowagent://pair?v=1&c=<secret>&u=<url>` → `/.well-known/cowagent` → `POST /auth/pair` for a
  `cowd.…` device token (Bearer). Fixed 2026-12-25; the parser is the single source of truth for
  `cowagent://pair` / `cowagent://connect` / JSON / bare-address payloads. **Open gap:** a Cow
  console is not an agent-server, so the web client still cannot chat with one — see
  `knowledge/projects/nova-agent.md`.
- Detail pages: `knowledge/projects/nova-agent.md`, `knowledge/concepts/thin-client-apk-size.md`.

## Hard limits of this machine (check before promising a build)

- The cgroup memory cap was **512 MB** until 2026-12-25 (`/sys/fs/cgroup/memory.max`, not
  writable) → `npm ci` got **OOM-killed (exit 137)** around ~460 MB. **As of 2026-12-25 it is
  8 GB**, so `vitest` and `tsc` run here again (verified: 40 cow-endpoint specs in 1.4 s).
- No JDK / Android SDK installed → still cannot build the APK here; the owner's machine does
  `npm ci && npm run android:apk`.
- **GitHub push works now** (owner supplied a PAT on 2026-12-20, stored as `GITHUB_TOKEN` in
  secure env config — never write the value into memory/knowledge files). Clone lives at
  `tmp/nova`, remote `PANUPHAN-AI`. The platform auto-commits `~/cow` memory/knowledge into that
  repo, so `main` moves while I work → **always `git fetch` + rebase before pushing**. No need to
  hand-export patches to `websites/` anymore.

## How the owner wants me to work

- He writes Thai with his own orthography (e.g. ใช้, ที่, ไม่) — do **not** block on matching or
  "fixing" it; validate new UI strings against the repo's translation corpus once and move on.
- **Action over analysis.** When he says do it, do it: get the feature and its tests running
  first, cosmetics later. He pushed back twice when I spent turns re-reading code
  ("อย่ายิงแต่อ่านอยู่ ใช้ให้ทำก็ทำ", "นานชิบหาย").
- Keep replies short, lead with what shipped and what is blocked.
