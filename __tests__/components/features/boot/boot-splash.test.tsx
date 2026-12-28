import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "test-utils";
import { BootSplash } from "#/components/features/boot/boot-splash";

describe("BootSplash", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("paints the launch poster edge to edge on first paint", () => {
    renderWithProviders(<BootSplash />);

    const splash = screen.getByTestId("boot-splash");
    expect(splash).toHaveAttribute("aria-hidden", "true");

    const poster = screen.getByTestId("boot-splash-mark");
    expect(poster.tagName).toBe("IMG");
    expect(poster.getAttribute("src")).toContain("panuphan-cockpit");
  });

  it("fades out and unmounts itself once the app has booted", () => {
    renderWithProviders(<BootSplash />);

    act(() => vi.advanceTimersByTime(1_200));
    expect(screen.getByTestId("boot-splash")).toHaveClass("opacity-0");

    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByTestId("boot-splash")).not.toBeInTheDocument();
  });

  it("lets a tap skip the rest of the intro", () => {
    renderWithProviders(<BootSplash />);

    fireEvent.click(screen.getByTestId("boot-splash"));
    expect(screen.getByTestId("boot-splash")).toHaveClass("opacity-0");
    expect(screen.getByTestId("boot-splash")).toHaveClass(
      "pointer-events-none",
    );

    act(() => vi.advanceTimersByTime(300));
    expect(screen.queryByTestId("boot-splash")).not.toBeInTheDocument();

    // The hold timer running out afterwards must not bring it back.
    act(() => vi.advanceTimersByTime(2_000));
    expect(screen.queryByTestId("boot-splash")).not.toBeInTheDocument();
  });

  it("stays out of the way when the intro already ran this session", () => {
    window.sessionStorage.setItem("panu-boot-splash-seen", "1");

    renderWithProviders(<BootSplash />);

    expect(screen.queryByTestId("boot-splash")).not.toBeInTheDocument();
  });
});
