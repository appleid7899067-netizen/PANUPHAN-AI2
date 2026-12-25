import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Android shell for the SPA build. The web bundle is a plain static app
 * (`ssr: false`), so it is copied into the native project unchanged; only the
 * Agent Server URL differs per install and is set from the app itself.
 */
const config: CapacitorConfig = {
  appId: "ai.panuphan.novaagent",
  appName: "ภาณุ",
  webDir: "build-mobile",
  android: {
    // Self-hosted Agent Servers are commonly plain http:// on a LAN, and the
    // WebView origin is https://localhost, so mixed content must be allowed.
    allowMixedContent: true,
    backgroundColor: "#0b0b0f",
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
