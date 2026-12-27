import type { AgentServerUICssVariableName } from "#/styles/agent-server-ui-style-scope";
import type { ColorThemeDefinition } from "../types";
import { NEUTRAL_SCALE, NEUTRAL_HEROUI } from "../palettes/neutral";

// Frosted-glass dark: the neutral ink scale stays, but every surface token
// becomes translucent so the wallpaper (default PANUPHAN poster) reads
// through the shell. Pair it with a wallpaper for the full effect; over a
// plain background the panels simply sit a shade lighter than the page.
// Text/muted tokens stay opaque greys from the scale, so contrast holds.
const GLASS_DARK_TOKENS: Partial<Record<AgentServerUICssVariableName, string>> =
  {
    "--oh-color-base": "rgba(7, 11, 19, 0.66)",
    "--oh-color-base-secondary": "rgba(12, 17, 27, 0.6)",
    "--oh-background": "rgba(7, 11, 19, 0.66)",
    "--oh-surface": "rgba(15, 21, 33, 0.58)",
    "--oh-surface-raised": "rgba(21, 28, 42, 0.66)",
    "--oh-surface-deep": "rgba(4, 6, 11, 0.72)",
    "--oh-overlay": "rgba(12, 17, 27, 0.78)",
    "--oh-segment": "rgba(15, 21, 33, 0.58)",
    "--oh-bg-dark": "rgba(7, 11, 19, 0.66)",
    "--oh-bg-light": "rgba(21, 28, 42, 0.6)",
    "--oh-bg-input": "rgba(24, 32, 46, 0.55)",
    "--oh-bg-workspace": "rgba(12, 17, 27, 0.6)",
    "--oh-bg-editor-sidebar": "rgba(12, 17, 27, 0.6)",
    "--oh-bg-editor-active": "rgba(21, 28, 42, 0.62)",
    "--oh-border": "rgba(148, 163, 184, 0.32)",
    "--oh-border-input": "rgba(148, 163, 184, 0.38)",
    "--oh-border-subtle": "rgba(148, 163, 184, 0.2)",
    "--oh-border-editor-sidebar": "rgba(148, 163, 184, 0.2)",
    "--oh-separator": "rgba(148, 163, 184, 0.22)",
    "--oh-surface-shadow": "0 10px 34px rgba(2, 6, 14, 0.38)",
    "--oh-interactive-hover": "rgba(255, 255, 255, 0.1)",
    "--oh-interactive-hover-low": "rgba(255, 255, 255, 0.06)",
    "--oh-interactive-active": "rgba(255, 255, 255, 0.14)",
    "--oh-interactive-selected": "rgba(125, 211, 252, 0.22)",
  };

export const glassDark: ColorThemeDefinition = {
  label: "Glass Dark",
  appearance: "dark",
  scale: NEUTRAL_SCALE,
  heroui: NEUTRAL_HEROUI,
  tokens: GLASS_DARK_TOKENS,
};
