import React from "react";
import panuphanPoster from "#/assets/branding/panuphan-team.webp";

const SEEN_KEY = "panu-boot-splash-seen";
// The artwork also backs the app itself, so the team poster gets a real beat
// over without the user waiting on an animation.
const HOLD_MS = 1_200;
const FADE_MS = 300;

type Phase = "visible" | "fading" | "gone";

/**
 * Branded intro shown while the app boots: the PANUPHAN AI poster fills the
 * screen edge to edge, so the first paint of the app is the artwork itself.
 * It appears once per session, a tap skips the rest of it, and it removes
 * itself so it never blocks clicks.
 *
 * The first render is always empty so the server markup and the hydrating
 * client agree; the session check happens after mount.
 */
export function BootSplash() {
  const [phase, setPhase] = React.useState<Phase>("gone");
  const started = React.useRef(false);

  // The hold running out and a tap both start the fade — only while the
  // intro is still showing, so a late hold timer can't bring it back.
  const fadeOut = React.useCallback(() => {
    setPhase((current) => (current === "visible" ? "fading" : current));
  }, []);

  React.useEffect(() => {
    if (!started.current) {
      if (window.sessionStorage.getItem(SEEN_KEY)) return;
      window.sessionStorage.setItem(SEEN_KEY, "1");
      started.current = true;
    }

    setPhase("visible");
    const fade = window.setTimeout(fadeOut, HOLD_MS);
    return () => window.clearTimeout(fade);
  }, [fadeOut]);

  React.useEffect(() => {
    if (phase !== "fading") return undefined;
    const done = window.setTimeout(() => setPhase("gone"), FADE_MS);
    return () => window.clearTimeout(done);
  }, [phase]);

  if (phase === "gone") return null;

  return (
    <div
      data-testid="boot-splash"
      aria-hidden
      onClick={fadeOut}
      className={`fixed inset-0 z-50 overflow-hidden bg-poster-backdrop transition-opacity duration-300 motion-reduce:transition-none ${
        // While fading, taps already reach the app underneath.
        phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <img
        data-testid="boot-splash-mark"
        src={panuphanPoster}
        alt=""
        aria-hidden
        fetchPriority="high"
        className="splash-poster-position absolute inset-0 size-full object-cover md:object-contain md:object-center"
      />
    </div>
  );
}
