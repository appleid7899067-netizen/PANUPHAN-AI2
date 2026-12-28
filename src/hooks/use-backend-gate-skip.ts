import React from "react";

/**
 * localStorage flag recording that the user chose to go into the app before
 * any backend works: "Skip for now" on the first-run onboarding or on the
 * backend recovery screen.
 *
 * A frontend-only deployment (static hosting such as Vercel) ships no agent
 * server, so without this the first screen was a dead end — skipping
 * onboarding landed on the Manage Backends recovery modal, which has no way
 * out. While the flag is set the root gate renders the app shell with a
 * "not connected" banner instead, and a backend can be added later from that
 * banner or the sidebar backend selector.
 *
 * The root gate clears the flag as soon as a backend connects, so a later
 * outage shows the recovery screen again (which offers the same skip).
 */
export const BACKEND_GATE_SKIPPED_STORAGE_KEY = "panuphan-backend-gate-skipped";
const BACKEND_GATE_SKIPPED_EVENT = "panuphan-backend-gate-skipped-changed";

export function readBackendGateSkipped(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      window.localStorage.getItem(BACKEND_GATE_SKIPPED_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

function writeBackendGateSkipped(skipped: boolean): void {
  try {
    if (skipped) {
      window.localStorage.setItem(BACKEND_GATE_SKIPPED_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(BACKEND_GATE_SKIPPED_STORAGE_KEY);
    }
  } catch {
    // Storage unavailable: the hook's in-tab state still carries the choice.
  }
  window.dispatchEvent(new Event(BACKEND_GATE_SKIPPED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === BACKEND_GATE_SKIPPED_STORAGE_KEY) {
      onChange();
    }
  };
  window.addEventListener(BACKEND_GATE_SKIPPED_EVENT, onChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(BACKEND_GATE_SKIPPED_EVENT, onChange);
    window.removeEventListener("storage", handleStorage);
  };
}

const readOnServer = () => false;

/**
 * Owner of the backend-gate skip choice. Only the root gate should call this;
 * screens that offer the skip receive its `skip` callback as a prop.
 */
export function useBackendGateSkip() {
  const stored = React.useSyncExternalStore(
    subscribe,
    readBackendGateSkipped,
    readOnServer,
  );
  // Mirrors the choice for this tab so the skip still works when storage is
  // unavailable (blocked cookies / storage access): it then just isn't
  // remembered across reloads.
  const [skippedInTab, setSkippedInTab] = React.useState(false);

  const skip = React.useCallback(() => {
    setSkippedInTab(true);
    writeBackendGateSkipped(true);
  }, []);

  const clear = React.useCallback(() => {
    setSkippedInTab(false);
    writeBackendGateSkipped(false);
  }, []);

  return { isSkipped: stored || skippedInTab, skip, clear } as const;
}
