# Knowledge log

## 2026-12-20

- Created `projects/nova-agent.md` (PANUPHAN AI repo shape, build commands, Cow QR/IP channel,
  two defects caught by tests, 512 MB cgroup limits verification here) and
  `concepts/thin-client-apk-size.md`; added both to `index.md`.
- Fix: dropped a dangling cross-link to `entities/panuphan-ai.md`, which was never created
  (index still shows entities empty). Rule reminder: link only to pages that exist.
- Pushed the Cow QR/IP channel to `PANUPHAN-AI@main` (`2b7fae2`, `34e7120`) after fetching +
  rebasing over the platform's own memory/knowledge commits; updated `projects/nova-agent.md`
  with the final hashes. Lesson recorded in `MEMORY.md`: `main` moves while I work, so
  fetch + rebase is mandatory before any push.

## 2026-12-25

- Corrected `concepts/thin-client-apk-size.md`: the "use BarcodeDetector instead of jsQR" advice
  was wrong for Android WebView (no Shape Detection API) and caused a dead QR scanner; now says
  BarcodeDetector when present + `jsqr@1.4.0` fallback, gate on `getUserMedia`.
- Created `concepts/android-webview-gotchas.md` (cleartext HTTP blocked by targetSdk, needs
  `usesCleartextTraffic` + `network_security_config`; no BarcodeDetector in WebView; APK workflow /
  `git branch -f main HEAD` / Railway host probe notes) and added it to `index.md`.
