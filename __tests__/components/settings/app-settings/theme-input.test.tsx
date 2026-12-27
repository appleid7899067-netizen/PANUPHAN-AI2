import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { ThemeInput } from "#/components/features/settings/app-settings/theme-input";
import {
  DEFAULT_COLOR_THEME,
  applyColorTheme,
  setColorTheme,
} from "#/themes/color-themes";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("ThemeInput", () => {
  beforeEach(() => {
    window.localStorage.clear();
    applyColorTheme(DEFAULT_COLOR_THEME);
  });

  it("shows the palette that is actually applied", () => {
    render(<ThemeInput />);
    const input = screen.getByLabelText("SETTINGS$COLOR_THEME");
    expect(input).toHaveValue("PANU Ink");

    act(() => setColorTheme("light-plus"));
    expect(input).toHaveValue("Light+");

    act(() => setColorTheme("paper"));
    expect(input).toHaveValue("Paper");
  });
});
