import React from "react";
import { BRAND } from "#/constants/brand";
import { MAIN_BOT } from "#/constants/bot";

const SEEN_KEY = "panu-boot-splash-seen";
const HOLD_MS = 1200;
const FADE_MS = 500;

type Phase = "visible" | "fading" | "gone";

function initialPhase(): Phase {
  if (typeof window === "undefined") return "gone";
  return window.sessionStorage.getItem(SEEN_KEY) ? "gone" : "visible";
}

/**
 * Branded intro shown while the app boots. The native launch theme paints the
 * same mark, so this only bridges the gap between the WebView's first paint and
 * the app's first screen; it appears once per session and removes itself so it
 * never blocks clicks.
 */
export function BootSplash() {
  const [phase, setPhase] = React.useState<Phase>(initialPhase);

  React.useEffect(() => {
    if (phase === "gone") return;

    window.sessionStorage.setItem(SEEN_KEY, "1");
    const fade = window.setTimeout(() => setPhase("fading"), HOLD_MS);
    const done = window.setTimeout(() => setPhase("gone"), HOLD_MS + FADE_MS);

    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(done);
    };
    // Runs once: later phase changes are driven by the timers above.
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      data-testid="boot-splash"
      role="img"
      aria-label={`${BRAND.name} — ${MAIN_BOT.name}`}
      className={`panuphan-intro-backdrop pointer-events-none fixed inset-0 z-50 transition-opacity duration-500 ${
        phase === "fading" ? "opacity-0" : "opacity-100"
      }`}
    />
  );
}
