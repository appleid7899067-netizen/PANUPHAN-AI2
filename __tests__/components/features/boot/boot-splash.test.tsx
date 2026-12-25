import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "test-utils";
import { BootSplash } from "#/components/features/boot/boot-splash";
import { BRAND } from "#/constants/brand";
import { MAIN_BOT } from "#/constants/bot";

describe("BootSplash", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens the app on the PANUPHAN AI intro poster", () => {
    renderWithProviders(<BootSplash />);

    const splash = screen.getByTestId("boot-splash");
    expect(splash).toHaveClass("panuphan-intro-backdrop");
    expect(splash).toHaveAccessibleName(`${BRAND.name} — ${MAIN_BOT.name}`);
  });

  it("fades out and unmounts itself once the app has booted", () => {
    renderWithProviders(<BootSplash />);

    act(() => vi.advanceTimersByTime(1300));
    expect(screen.getByTestId("boot-splash")).toHaveClass("opacity-0");

    act(() => vi.advanceTimersByTime(600));
    expect(screen.queryByTestId("boot-splash")).not.toBeInTheDocument();
  });

  it("stays out of the way when the intro already ran this session", () => {
    window.sessionStorage.setItem("panu-boot-splash-seen", "1");

    renderWithProviders(<BootSplash />);

    expect(screen.queryByTestId("boot-splash")).not.toBeInTheDocument();
  });
});
