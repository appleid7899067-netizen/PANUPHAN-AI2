import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HOME_PREWARM_DELAY_MS,
  useHomeSandboxPrewarm,
  type HomeSandboxPrewarmOptions,
} from "#/hooks/mutation/use-home-sandbox-prewarm";
import type { CreateConversationResponse } from "#/hooks/mutation/use-create-conversation";

const warmResponse = {
  conversation_id: "task-warm-1",
  task_id: "warm-1",
} as unknown as CreateConversationResponse;

function setup(overrides: Partial<HomeSandboxPrewarmOptions> = {}) {
  const start = vi.fn().mockResolvedValue(warmResponse);
  const initialProps: HomeSandboxPrewarmOptions = {
    enabled: true,
    signature: "sig-A",
    start,
    ...overrides,
  };
  const hook = renderHook(
    (props: HomeSandboxPrewarmOptions) => useHomeSandboxPrewarm(props),
    {
      initialProps,
    },
  );
  return { start, ...hook };
}

describe("useHomeSandboxPrewarm", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("starts the warm-up only after the typing pause elapses", () => {
    const { start, result } = setup();

    act(() => result.current.noteTextLength(5));
    expect(start).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS - 1));
    expect(start).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("keeps deferring while the user keeps typing", () => {
    const { start, result } = setup();

    act(() => result.current.noteTextLength(1));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS / 2));
    act(() => result.current.noteTextLength(2));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS / 2));
    expect(start).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS / 2));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("never starts for empty text, and cancels a pending start when cleared", () => {
    const { start, result } = setup();

    act(() => result.current.noteTextLength(0));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS * 2));
    expect(start).not.toHaveBeenCalled();

    act(() => result.current.noteTextLength(3));
    act(() => result.current.noteTextLength(0));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS * 2));
    expect(start).not.toHaveBeenCalled();
  });

  it("never starts while disabled or without a signature", () => {
    const disabled = setup({ enabled: false });
    act(() => disabled.result.current.noteTextLength(5));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS * 2));
    expect(disabled.start).not.toHaveBeenCalled();
    disabled.unmount();

    const unsigned = setup({ signature: null });
    act(() => unsigned.result.current.noteTextLength(5));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS * 2));
    expect(unsigned.start).not.toHaveBeenCalled();
  });

  it("does not restart while a warm-up for the same signature is running", () => {
    const { start, result } = setup();

    act(() => result.current.noteTextLength(1));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS));
    expect(start).toHaveBeenCalledTimes(1);

    act(() => result.current.noteTextLength(10));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS * 2));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("hands the warm-up to consume() once, for the matching signature only", async () => {
    const { start, result } = setup();

    act(() => result.current.noteTextLength(4));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS));
    expect(start).toHaveBeenCalledTimes(1);

    let consumed: Promise<CreateConversationResponse> | null = null;
    act(() => {
      consumed = result.current.consume("sig-A");
    });
    expect(consumed).not.toBeNull();
    await expect(consumed).resolves.toBe(warmResponse);

    // Single-use: a second submit must create for itself.
    let second: Promise<CreateConversationResponse> | null = null;
    act(() => {
      second = result.current.consume("sig-A");
    });
    expect(second).toBeNull();
  });

  it("abandons the warm-up when the signature changes before submit", async () => {
    const { start, result, rerender } = setup();

    act(() => result.current.noteTextLength(4));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS));
    expect(start).toHaveBeenCalledTimes(1);

    // Launch choices changed (e.g. different repository picked).
    rerender({ enabled: true, signature: "sig-B", start });

    let consumed: Promise<CreateConversationResponse> | null = null;
    act(() => {
      consumed = result.current.consume("sig-B");
    });
    expect(consumed).toBeNull();

    // Typing again warms up under the new signature.
    act(() => result.current.noteTextLength(5));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS));
    expect(start).toHaveBeenCalledTimes(2);

    act(() => {
      consumed = result.current.consume("sig-B");
    });
    expect(consumed).not.toBeNull();
    await expect(consumed).resolves.toBe(warmResponse);
  });

  it("forgets a failed warm-up so the submit falls back to a fresh create", async () => {
    const start = vi.fn().mockRejectedValue(new Error("boot failed"));
    const { result } = setup({ start });

    act(() => result.current.noteTextLength(4));
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS));
    expect(start).toHaveBeenCalledTimes(1);

    // Let the rejection land (and the hook forget the warm-up).
    await act(async () => {});

    let consumed: Promise<CreateConversationResponse> | null = null;
    act(() => {
      consumed = result.current.consume("sig-A");
    });
    expect(consumed).toBeNull();
  });

  it("does not start after unmount", () => {
    const { start, result, unmount } = setup();

    act(() => result.current.noteTextLength(4));
    unmount();
    act(() => vi.advanceTimersByTime(HOME_PREWARM_DELAY_MS * 2));
    expect(start).not.toHaveBeenCalled();
  });
});
