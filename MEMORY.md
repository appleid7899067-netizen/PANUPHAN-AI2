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
  **scanning the host's QR** or **typing its IP**. Added 2026-12-20 (**pushed to `main`** as
  `2b7fae2` + `34e7120`); the parser is the single source of truth for `cowagent://` / JSON /
  bare-address payloads.
- Detail pages: `knowledge/projects/nova-agent.md`, `knowledge/concepts/thin-client-apk-size.md`.

## Hard limits of this machine (check before promising a build)

- cgroup memory cap is **512 MB** (`/sys/fs/cgroup/memory.max`, not writable) → `npm ci` on a
  big repo gets **OOM-killed (exit 137)** around ~460 MB. `vitest`, `tsc`, vite and the Gradle
  APK build **cannot run here**. Workaround that worked: transpile the pure logic with a scratch
  esbuild (`/tmp/esb`) and run the specs through a tiny harness.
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
