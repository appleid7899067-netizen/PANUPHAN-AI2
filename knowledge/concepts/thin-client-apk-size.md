# Thin-client APK: how to stay small while reaching any cloud

Question behind NovaAgent ([[nova-agent]]): "make the APK as light as `cow`, and let it connect
to every cloud, with OpenHands as the main path". The size answer and the architecture answer
are the same decision — where the agent server lives.

## The rule

**Weight lives in whatever runs the agent.** A client that only talks HTTP/WebSocket to an
agent server stays a WebView (~6 MB release). The moment the APK bundles a runtime to *be* the
server, it inherits an interpreter + tools + sandbox:

| Shape | What ships inside | Typical size |
|---|---|---|
| Remote only (OpenHands Cloud / self-hosted URL) | WebView + SPA only | ~6 MB release / ~11 MB debug |
| Bundled agent-server (python/uv/node on device) | + CPython or node, uv, git, docker CLI | 100–300 MB |
| Full IDE on device | + monaco, xterm, mermaid | +tens of MB of JS |

So "light like cow" == keep the client thin and push execution to the host that already has
the disk (a desktop, a VPS, OpenHands Cloud). Never package the runtime into the APK.

## Measured cost of the heavy JS deps (unpacked, from the npm registry)

- `monaco-editor` **76 MB** (editor + its workers) — the single biggest lever
- `posthog-js` 28 MB, `mermaid` 15 MB, `framer-motion` 10 MB, `@xterm/xterm` 5 MB,
  `react-syntax-highlighter` 2 MB, `@heroui/react` 2 MB

After tree-shaking/bundling these are smaller, but the ranking holds: drop the editor and the
diagram engine from the mobile bundle first. Existing levers in the repo: R8 + resource
shrinking on release builds, and `scripts/stage-mobile-assets.mjs` excluding `build/server`
(SSR output) and the dev mockServiceWorker from `build-mobile/`.

## What NOT to add for new features

Prefer platform capabilities over npm packages on Android — the difference is megabytes, not
lines:

- **QR decoding** → `BarcodeDetector` **when it exists**, plus a tiny JS fallback. ⚠️ Corrected
  2026-12-25: **Android WebView does NOT expose the Shape Detection API** — `BarcodeDetector` is a
  Chrome-app feature. Gating the scanner on it (`isQrScanSupported()`) left the scan button
  permanently dead in the APK. Fix that shipped: `jsqr@1.4.0` (~40 KB) as fallback — grab a frame,
  draw to canvas, `getImageData`, downscale to ~640 px, `inversionAttempts: "attemptBoth"`; try
  the native detector first and fall through to jsQR on throw. Gate support on `getUserMedia`
  only. See [Android WebView gotchas](android-webview-gotchas.md).
- **Camera** → `getUserMedia` + declared `CAMERA` permission (Capacitor's bridge forwards the
  renderer's prompt) instead of `@capacitor/camera`.
- **Fonts/icons** → `react-icons` is a collection; import from the specific set, not the root.

## Provider breadth without bloat

"Connect any brand" is a **server-side** concern, not a client one. The client already covers
~26 providers by name (`src/utils/map-provider.ts`: openai, azure, vertex_ai, gemini, anthropic,
bedrock, sagemaker, mistral, groq, deepinfra, fireworks, cloudflare, replicate, ollama,
openrouter, moonshot, clarify, lemonade, …) because it just forwards the model/provider string
to the agent server. To reach anything else, route the server through an OpenAI-compatible
gateway (LiteLLM / OpenRouter) rather than adding SDKs to the app: one endpoint, any brand,
zero added APK size.

## Build/size verification loop

```bash
npm run android:apk          # debug, installable as-is
npm run android:apk:release  # R8 + shrunk resources — compare these two numbers
aapt dump badging app-release-unsigned.apk | head    # permissions/abi actually baked in
```
Anything that moves the release number is a dependency decision, not a code decision.
