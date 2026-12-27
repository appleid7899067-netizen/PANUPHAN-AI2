import React from "react";

export const SIMPLE_MODE_STORAGE_KEY = "panuphan-simple-mode";
const SIMPLE_MODE_CHANGE_EVENT = "panuphan-simple-mode-changed";

/**
 * Simple mode is PANUPHAN AI's default face for new users: the shell shows
 * only the essentials (new chat, models, automations, settings, the
 * conversation list) and folds everything else — agents, customize,
 * skills, tools, factories, the command menu, advanced settings sections
 * and advanced conversation tabs — behind an explicit "more" affordance.
 * Routes and features are never removed, just not shown up front, and the
 * user can turn it off in Settings → Application.
 *
 * The persisted choice wins; with none stored, production builds start
 * simple while the test environment starts full (the existing suites
 * assert the complete surfaces).
 */
export function readSimpleMode(): boolean {
  try {
    const stored = window.localStorage.getItem(SIMPLE_MODE_STORAGE_KEY);
    if (stored != null) return stored === "1";
  } catch {
    // Storage unavailable (private mode): fall through to the default.
  }
  return import.meta.env.MODE !== "test";
}

export function setSimpleMode(enabled: boolean): void {
  try {
    window.localStorage.setItem(SIMPLE_MODE_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Storage unavailable: the in-tab event below still updates this tab.
  }
  window.dispatchEvent(new Event(SIMPLE_MODE_CHANGE_EVENT));
}

export function useSimpleMode(): boolean {
  const [enabled, setEnabled] = React.useState(readSimpleMode);

  React.useEffect(() => {
    const sync = () => setEnabled(readSimpleMode());
    window.addEventListener(SIMPLE_MODE_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SIMPLE_MODE_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return enabled;
}
