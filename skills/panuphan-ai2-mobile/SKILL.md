---
name: panuphan-ai2-mobile
description: Work on the owner's PANUPHAN AI2 repo (github.com/appleid7899067-netizen/PANUPHAN-AI2) — the React Native + Chaquopy mobile app under `mobile/` and the Capacitor thin client at the repo root. Use when the user says "PANUPHAN AI2", "mobile/", "cowagent-mobile", "APK", "build APK", "translate the app to Thai", "เพิ่มภาษาไทย", "MCP in the app", "background image / ภาพพื้นหลัง", "rebrand", or asks to push/build/install the Android app.
---

# PANUPHAN AI2 — mobile app + thin client

Repo: `https://github.com/appleid7899067-netizen/PANUPHAN-AI2` (default branch `main`,
real history ~6.2k commits, platform auto-commits `~/cow` memory/knowledge into it).
Local clone: `/home/agent/cow/tmp/ai2` (older thin-client clone: `/home/agent/cow/tmp/nova`,
repo `PANUPHAN-AI`; orphan fork `PANUPHAN-xAI` — neither is canonical any more).

## Two apps, don't mix them up

| | repo root (`src/`, `android/`) | `mobile/` |
|---|---|---|
| stack | React SPA + Electron + Capacitor WebView | **React Native + Chaquopy Python kernel** |
| package | `ai.panuphan.novaagent` | `ai.panuphan.app` (classes `ai.cowagent.app.*`) |
| APK | ~12 MB debug / 7 MB release | **~65 MB, arm64-v8a only, minSdk 24** |
| talks to | external agent-server (LAN/cloud) | in-device Python cow kernel on `127.0.0.1` |
| i18n | 17 languages (`src/i18n/translation.json`) | `mobile/src/i18n/messages/*.ts` — zh/en/th |

The owner said to move **all mobile work to PANUPHAN AI2 → `mobile/`**.

## Build (this box cannot build anything locally)

No JDK / Android SDK and a 512 MB cgroup (npm OOM, exit 137). **Build on GitHub Actions:**

- Push touching `mobile/src/**` triggers `android-check.yml` automatically → artifact
  `panuphan-ai-arm64-apk`.
- Thin client: dispatch `android-apk.yml` with `{"ref":"main"}` → `app-debug.apk` +
  `app-release-unsigned.apk`.
- Download the artifact, then hand the APK to the owner (`tmp/apk*/`).

Push: `git fetch` + rebase first (platform commits memory while you work), then push `main`
with the PAT that is already in the remote URL. **Never print or store the token value.**

## i18n conventions (`mobile/src/i18n`)

- One file per module in `messages/` (`common`, `connect`, `devices`, `engine`, `phone`,
  `board`, `files`, `assets`, `access`, `knowledge`, `skills`, `chat`, `settings`, `tasks`).
- Each file: `const th: Record<keyof typeof zh, string>` (type keeps keys in sync) and
  `export default { zh, en, th }`.
- Wire a new language: `Lang = 'zh' | 'en' | 'th'` in `i18n/index.ts`, add to `DICTS`,
  `systemLang()` locale detection, picker in `SettingsScreen` + `LoginScreen`, export from
  `messages/index.ts`, label maps, and the parity test (`i18n.test.ts`).
- Always verify every locale file against `zh`: same key set **and** same `{placeholder}`s
  (small script, e.g. `checkth.mjs`); run before committing.

## APK install pitfalls to tell the owner up front

- The APK is signed with the generic **Android Debug** key → if an older `ai.panuphan.app` is
  installed, "can't install" means uninstall the old one first.
- `arm64-v8a` only (Chaquopy) → 32-bit phones can't install it at all.
- `minSdk 24` → Android 7+.

## Open work / roadmap

- Background image picked from the device: `backgroundImage` in the prefs store (AsyncStorage)
  → `useTheme()` returns `screenBg = transparent` when set → `<Image>` behind the navigator
  with a scrim for readability → picker (`react-native-image-picker`) in Settings.
- MCP: add/edit/delete server, `mcp.json` paste, connection test + tool list exist; missing:
  marketplace, health auto-recheck, per-tool status.

## Related notes

- WebView/Capacitor bugs (cleartext HTTP, BarcodeDetector, jsQR): see the knowledge base page
  "Android WebView gotchas".
