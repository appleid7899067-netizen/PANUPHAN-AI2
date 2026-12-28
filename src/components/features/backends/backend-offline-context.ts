import React from "react";

/**
 * Why the app shell is showing without a working backend. Only set by the
 * root gate after the user chose "Skip for now" on the backend gate:
 * - `no-backend`: nothing is configured yet (e.g. a frontend-only deployment).
 * - `unreachable`: a backend is configured but cannot be reached right now.
 */
export type BackendOfflineReason = "no-backend" | "unreachable";

export const BackendOfflineContext =
  React.createContext<BackendOfflineReason | null>(null);

/** `null` when the active backend works (or the gate was not skipped). */
export function useBackendOfflineReason(): BackendOfflineReason | null {
  return React.useContext(BackendOfflineContext);
}
