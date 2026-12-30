import { describe, expect, it } from "vitest";
import {
  STARTUP_FAST_POLL_INTERVAL_MS,
  STARTUP_POLL_INTERVAL_MS,
  STARTUP_SLOW_POLL_INTERVAL_MS,
  getStartupPollIntervalMs,
} from "./startup-poll-interval";

describe("getStartupPollIntervalMs", () => {
  it("polls fast while a warm start is still coming up", () => {
    expect(getStartupPollIntervalMs(0)).toBe(STARTUP_FAST_POLL_INTERVAL_MS);
    expect(getStartupPollIntervalMs(9_999)).toBe(STARTUP_FAST_POLL_INTERVAL_MS);
  });

  it("polls every second through the cold-start window", () => {
    expect(getStartupPollIntervalMs(10_000)).toBe(STARTUP_POLL_INTERVAL_MS);
    expect(getStartupPollIntervalMs(45_000)).toBe(STARTUP_POLL_INTERVAL_MS);
    expect(getStartupPollIntervalMs(59_999)).toBe(STARTUP_POLL_INTERVAL_MS);
  });

  it("back off to the slow cadence once the start is long-running", () => {
    expect(getStartupPollIntervalMs(60_000)).toBe(
      STARTUP_SLOW_POLL_INTERVAL_MS,
    );
    expect(getStartupPollIntervalMs(600_000)).toBe(
      STARTUP_SLOW_POLL_INTERVAL_MS,
    );
  });

  it("treats a negative/unparseable age as long-running, never busy-looping", () => {
    expect(getStartupPollIntervalMs(-1)).toBe(STARTUP_SLOW_POLL_INTERVAL_MS);
    expect(getStartupPollIntervalMs(Number.NaN)).toBe(
      STARTUP_SLOW_POLL_INTERVAL_MS,
    );
  });
});
