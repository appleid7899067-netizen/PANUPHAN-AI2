import type { AgentServerUICssVariableName } from "#/styles/agent-server-ui-style-scope";
import type { ColorThemeDefinition } from "../types";
import { lightPlus, LIGHT_PLUS_TOKENS } from "./light-plus";

// Frosted-glass light: Light+'s ink scale and tokens stay, but surfaces turn
// translucent white so a wallpaper reads through the shell. Pair it with a
// wallpaper for the full effect; over a plain background the panels render
// as soft white glass. Text tokens keep Light+'s contrast-proven values.
// Outlines and interactive fills carry more ink than the opaque palettes need:
// the same alpha over near-white glass would drop below the 3:1 non-text floor.
const GLASS_LIGHT_SURFACES: Partial<
  Record<AgentServerUICssVariableName, string>
> = {
  "--oh-color-base": "rgba(255, 255, 255, 0.58)",
  "--oh-color-base-secondary": "rgba(241, 245, 249, 0.55)",
  "--oh-background": "rgba(255, 255, 255, 0.58)",
  "--oh-surface": "rgba(248, 250, 252, 0.52)",
  "--oh-surface-raised": "rgba(255, 255, 255, 0.68)",
  "--oh-surface-deep": "rgba(226, 232, 240, 0.58)",
  "--oh-overlay": "rgba(255, 255, 255, 0.82)",
  "--oh-segment": "rgba(248, 250, 252, 0.55)",
  "--oh-bg-dark": "rgba(255, 255, 255, 0.58)",
  "--oh-bg-light": "rgba(241, 245, 249, 0.55)",
  "--oh-bg-input": "rgba(255, 255, 255, 0.65)",
  "--oh-bg-workspace": "rgba(241, 245, 249, 0.55)",
  "--oh-bg-editor-sidebar": "rgba(241, 245, 249, 0.55)",
  "--oh-bg-editor-active": "rgba(226, 232, 240, 0.6)",
  "--oh-border": "rgba(15, 23, 42, 0.55)",
  "--oh-border-input": "rgba(15, 23, 42, 0.6)",
  "--oh-border-subtle": "rgba(15, 23, 42, 0.14)",
  "--oh-border-editor-sidebar": "rgba(15, 23, 42, 0.14)",
  "--oh-separator": "rgba(15, 23, 42, 0.16)",
  "--oh-surface-shadow": "0 10px 34px rgba(15, 23, 42, 0.14)",
  "--oh-interactive-hover": "rgba(15, 23, 42, 0.14)",
  "--oh-interactive-hover-low": "rgba(15, 23, 42, 0.09)",
  "--oh-interactive-active": "rgba(15, 23, 42, 0.2)",
  "--oh-interactive-selected": "rgba(0, 122, 204, 0.16)",
};

export const glassLight: ColorThemeDefinition = {
  label: "Glass Light",
  appearance: "light",
  scale: lightPlus.scale,
  heroui: lightPlus.heroui,
  tokens: { ...LIGHT_PLUS_TOKENS, ...GLASS_LIGHT_SURFACES },
};
