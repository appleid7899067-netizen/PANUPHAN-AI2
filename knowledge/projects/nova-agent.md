# NovaAgent / PANUPHAN AI — thin Android client for OpenHands

Repo: https://github.com/appleid7899067-netizen/PANUPHAN-AI (was cloned under the name
NovaAgent; the repo has been renamed/rebranded — launcher label **PANU AI**, product
**PANUPHAN AI**, fork of [OpenHands](https://github.com/OpenHands/OpenHands) agent-canvas).

Owner's goal: an APK that is **light** (like the local `cow` workspace) and can connect to
**any** cloud, with **OpenHands as the main path**. That architecture already exists in this
repo — see [[thin-client-apk-size]] before suggesting anything heavier.

## Shape of the thing

- `src/` = React SPA (react-router 8, heroui, tanstack-query, monaco, xterm). One codebase,
  three shells: web, Electron (`electron/`), Android via Capacitor 9 (`android/`).
- The app is **only a client**. There is no agent server inside the APK. A backend is a URL:
  OpenHands Cloud (`kind: "cloud"`, cookie or api-key) or self-hosted agent-server
  (`kind: "local"`, probed at `/api/settings` + `/server_info`).
- Native platform check: `src/utils/platform.ts` → `isNativeMobileApp()` reads
  `window.Capacitor`; local-stack features (terminal, docker, local paths, bundling a server)
  are hidden on Android, not stubbed.
- Agent server contract: `@openhands/typescript-client`, minimum version pinned in
  `config/defaults.json` (`compatibility.minimumAgentServer`).

## Build

```bash
npm ci
npm run android:apk        # debug → android/app/build/outputs/apk/debug/app-debug.apk (~11 MB)
npm run android:apk:release
npm run android:aab        # Play bundle (~6.5 MB), unsigned
```

Needs Node 24, JDK 21, Android SDK `platforms;android-37.0` + `build-tools;37.0.0`.
Release runs R8 + resource shrinking (that is the 11 MB → 6 MB gap).
`scripts/stage-mobile-assets.mjs` copies `build/` → `build-mobile/` minus `server/` (SSR) and the
dev MSW worker — that is the whole "keep the APK light" trick on the JS side.

## Work done here — the Cow connection channel (pushed: `2b7fae2` + `34e7120` on `main`)

Added an entry point for connecting to a **Cow agent** (the disk the agent lives on) by
scanning its QR or typing its IP, next to *Add Backend*:

- `src/api/backend-registry/cow-endpoint.ts` — one parser for all payload shapes
  (`cowagent://connect?host=…&port=…&key=…`, JSON, bare `ip[:port]`), plus
  `resolveOrigin` (LAN/loopback → `http`, public → `https`, explicit `http://` on a public host
  is **refused**, not upgraded) and default port **8000**. Probe delegates to
  `validateLocalBackend`, so nothing Cow-proprietary is on the wire.
- `src/utils/cow-qr.ts` — platform `BarcodeDetector` (Play Services on Android) over
  `getUserMedia`, + screenshot pick. **No new npm dependency**, which is why the APK size is
  unchanged — the alternative (bundling a JS decoder) would cost megabytes.
- `src/components/features/backends/cow-connect-modal.tsx` — scan tab / address tab, typed API
  key overrides the QR's (a QR may carry a short-lived pairing key).
- `android/app/src/main/AndroidManifest.xml` — `CAMERA`, `INTERNET`,
  `uses-feature camera required=false`, plus `<queries>` for `com.google.android.gms`
  (package visibility is what makes `BarcodeDetector` exist at all on Android 11+).
- 28 `COW$*` keys in `src/i18n/translation.json` (all 17 languages), regenerated into
  `src/i18n/declaration.ts` + `public/locales/` via `node scripts/make-i18n-translations.cjs`.

### Two real defects the tests caught

1. `parseDeepLink` did `const [, rest] = match` → took the **scheme** (group 1) instead of the
   remainder (group 2), so every QR decoded to host `cowagent:8000`. Silent, 100% reproducible,
   would have shipped broken.
2. A bare authority with a broken port (`10.0.0.1:70000`) reported `no-host` instead of
   `invalid-port` → wrong instruction to the user.

### Verification status (important)

`npm ci` **cannot finish on this machine**: the container has a 512 MB cgroup
(`/sys/fs/cgroup/memory.max`) and npm is OOM-killed (exit 137) around 460 MB of `node_modules`.
So here I could not run `vitest`, `tsc`, `react-router build`, or the APK build.

What was verified instead: the parser + its 22 specs were transpiled with a locally installed
esbuild into a standalone module and executed under a hand-rolled harness → **22/22 pass**
(harness lives in `/tmp/cowcheck`, deliberately not committed). Every touched file was
esbuild-parse-checked. Type-level and runtime integration still need one run on the owner's
machine.

**Status 2026-12-20 10:xx**: both commits are now on `origin/main` of `PANUPHAN-AI`
(`2b7fae2` channel + `34e7120` lens/copy trim), rebased over the platform's memory commits.
The owner's remaining step is one `npm ci && npm run android:apk` on his box; the exported
`websites/nova-cow-channel.patch` is superseded and kept only as a backup.

## PANUPHAN-AI2 — the current repo (2026-12-25)

`https://github.com/appleid7899067-netizen/PANUPHAN-AI2` is now the canonical repo (real
history, ~6.2k commits; the `PANUPHAN-AI` / `PANUPHAN-xAI` copies are orphan/thin variants).
It holds **two** apps:

- repo root — the thin Capacitor client described on this page (~12 MB APK), plus the two fixes
  ported here: `usesCleartextTraffic` + `network_security_config.xml` and the `jsqr` QR fallback.
- `mobile/` — a **standalone React Native + Chaquopy app** (`ai.panuphan.app`, ~65 MB,
  arm64-v8a, minSdk 24) that runs the Python cow kernel in-device on `127.0.0.1` and talks to
  it over HTTP. This is where the owner wants mobile development to continue: Thai i18n
  (14 modules × 2,070 keys) and the "PANUPHAN AI2" rebrand are done, next is a device-picked
  background image and MCP features. Builds come from `android-check.yml` on push.

## Cow pairing is `cowagent://pair`, not `cowagent://connect` (2026-12-25)

The owner scanned the real QR from a hosted console (`pqc7ebng18.cowagent.app`, managed
instance `ins-pqc7ebng18`) — the payload is:

```
cowagent://pair?v=1&c=<secret>&u=<url>[&u=<url>…]
```

So the earlier `cowagent://connect?host=…&key=…` shape was invented and never matched a real
host. The host's own protocol (`channel/web/api/devices.py`, mobile client
`mobile/src/api/pairing.ts`):

1. `GET  {url}/.well-known/cowagent` → `{type:"instance", protocol:1, id, auth:{required, methods}}`
2. `POST {url}/auth/pair` with `{code, device:{name, platform}}` → `{status:"success", token,
   device, instance}` — the code is single-use, TTL 300 s, rate-limited (`reason:"locked"`).
   The short code printed under the QR (`Q27K-CUEE`) redeems the same way as the secret.
3. The device token (`cowd.…`) is read from `Authorization: Bearer …` (or `?token=`), never
   `X-Session-API-Key`.

Implemented in `src/api/backend-registry/cow-endpoint.ts` (`parsePairLink`, `discoverCowInstance`,
`pairCowTarget`, `cowBackendFromPairing`, `authScheme: "bearer"` on `Backend`), tests in
`cow-endpoint.test.ts` (40 pass with vitest — the sandbox now has 8 GB, so vitest/tsc run).
Verified in the browser against a mock console and against the real host: the screenshot's
QR decodes, discovers the instance, and the host answers `invalid_code` once the 5-minute
code has expired.

**Still open (the real blocker):** a Cow console is *not* an agent-server. The web client's
whole data layer calls `/server_info`, `/api/settings`, `/api/conversations…` — the console
answers 404/401 for all of them (it speaks `/message`, `/poll`, `/stream`). So pairing works
and the backend is stored with its token, but the app then shows the backend as Disconnected
and lands on the recovery screen. To actually chat with a Cow console the web app needs a Cow
console client (port `mobile/src/api/cowApi.ts` + a conversation adapter), or it must point at
a host that also runs `openhands-agent-server`.

## See also

- [[thin-client-apk-size]] — why "bundle the agent in the APK" is the wrong move

_(Repo/brand notes live on this page — there is no separate `entities/` page yet, so don't
cross-link to one that doesn't exist.)_
