# Android WebView / Capacitor gotchas (Capacitor APK)

Bugs that only show up inside the packaged APK, not in Chrome on desktop. Found while debugging
the CowAgent APK (see [NovaAgent / PANUPHAN AI](../projects/nova-agent.md) and
[thin-client APK size](thin-client-apk-size.md)).

## 1. Cleartext HTTP is blocked at the socket layer

`targetSdk 35+` (this app: 37) blocks plain `http://` before the request ever leaves the WebView.
The app sends LAN Cow hosts to `http://<ip>:8000` (`isPublicCowHost()` → false → `http`), so "can't
connect" is the default, silently.

- `capacitor.config.ts` `allowMixedContent: true` is a **different layer** — it does not help.
- Fix: `android:usesCleartextTraffic="true"` in `AndroidManifest.xml` **and**
  `android:networkSecurityConfig="@xml/network_security_config"` with a `<base-config
  cleartextTrafficPermitted="true">` — you cannot list raw IPs in `<domain>`.
- Verify after build: unzip the APK and check the **merged** manifest has both attributes.

## 2. No Shape Detection API in WebView

`window.BarcodeDetector` exists in Chrome (the app) but not in Android WebView. Any feature gated
on it is dead on device — see the QR note in [thin-client APK size](thin-client-apk-size.md).
Rule: probe the *capability you actually need* (`navigator.mediaDevices.getUserMedia`) and keep a
pure-JS fallback (`jsqr`, ~40 KB).

## 3. Silent failures are the norm

Both bugs above surfaced to the user as a vague "can't connect" / "scan does nothing". When a
WebView feature fails, assume a missing platform API or a manifest-level block first, not app logic.

## CI / repo notes for this project

- Build: dispatch `.github/workflows/android-apk.yml` (`ref: main`) → ~4 min → artifacts
  `app-debug.apk` (~12 MB, installable) and `app-release-unsigned.apk` (~7 MB, needs signing).
- The repo's default branch is `main` while the working branch was `master` → run
  `git branch -f main HEAD` before pushing, or GitHub shows only "Initial commit".
- Host probes: the Railway CowAgent host has no `/api/settings` or `/server_info` (404) — only
  `/api/health` + `/api/version`. The client probe must tolerate that.
