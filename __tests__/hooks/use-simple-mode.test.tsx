import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  readSimpleMode,
  setSimpleMode,
  SIMPLE_MODE_STORAGE_KEY,
  useSimpleMode,
} from "#/hooks/use-simple-mode";

describe("useSimpleMode", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("defaults to off in the test environment when nothing is stored", () => {
    expect(readSimpleMode()).toBe(false);

    const { result } = renderHook(() => useSimpleMode());
    expect(result.current).toBe(false);
  });

  it("honors the stored choice", () => {
    window.localStorage.setItem(SIMPLE_MODE_STORAGE_KEY, "1");
    expect(readSimpleMode()).toBe(true);

    window.localStorage.setItem(SIMPLE_MODE_STORAGE_KEY, "0");
    expect(readSimpleMode()).toBe(false);
  });

  it("persisting a choice updates mounted hooks", () => {
    const { result } = renderHook(() => useSimpleMode());
    expect(result.current).toBe(false);

    act(() => setSimpleMode(true));
    expect(result.current).toBe(true);
    expect(window.localStorage.getItem(SIMPLE_MODE_STORAGE_KEY)).toBe("1");

    act(() => setSimpleMode(false));
    expect(result.current).toBe(false);
    expect(window.localStorage.getItem(SIMPLE_MODE_STORAGE_KEY)).toBe("0");
  });

  it("syncs across tabs via the storage event", () => {
    const { result } = renderHook(() => useSimpleMode());
    expect(result.current).toBe(false);

    act(() => {
      window.localStorage.setItem(SIMPLE_MODE_STORAGE_KEY, "1");
      window.dispatchEvent(new Event("storage"));
    });

    expect(result.current).toBe(true);
  });
});
