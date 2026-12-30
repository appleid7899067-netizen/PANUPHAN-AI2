/**
 * Shared cadence for polling a sandbox/conversation that is still
 * starting. Cold starts rarely finish inside the first seconds — they
 * land across the first minute — so the poll tiers are:
 *
 * - 500ms for the first 10s (warm starts surface almost immediately),
 * - 1000ms until 60s (the cold-start window; worst-case detection
 *   latency 1s instead of 3s),
 * - 3000ms after that (a start still running past a minute is stuck or
 *   queued server-side, where polling harder buys nothing).
 *
 * Every hook waiting on sandbox readiness (start tasks, sub-conversation
 * tasks, the active conversation's `conversation_url`/`sandbox_status`)
 * uses this one helper so the cadences cannot drift apart again.
 */
export const STARTUP_FAST_POLL_INTERVAL_MS = 500;
export const STARTUP_FAST_POLL_WINDOW_MS = 10_000;
export const STARTUP_POLL_INTERVAL_MS = 1000;
export const STARTUP_POLL_WINDOW_MS = 60_000;
export const STARTUP_SLOW_POLL_INTERVAL_MS = 3000;

/** Poll interval for a start that has been running for `elapsedMs`. */
export function getStartupPollIntervalMs(elapsedMs: number): number {
  // A negative or unparseable age (clock skew, bad `created_at`) must not
  // busy-loop at the fast cadence forever.
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    return STARTUP_SLOW_POLL_INTERVAL_MS;
  }
  if (elapsedMs < STARTUP_FAST_POLL_WINDOW_MS) {
    return STARTUP_FAST_POLL_INTERVAL_MS;
  }
  if (elapsedMs < STARTUP_POLL_WINDOW_MS) {
    return STARTUP_POLL_INTERVAL_MS;
  }
  return STARTUP_SLOW_POLL_INTERVAL_MS;
}
