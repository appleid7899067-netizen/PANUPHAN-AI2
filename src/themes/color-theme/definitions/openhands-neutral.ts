import type { AgentServerUICssVariableName } from "#/styles/agent-server-ui-style-scope";
import type { ColorThemeDefinition } from "../types";
import { NEUTRAL_SCALE, NEUTRAL_HEROUI } from "../palettes/neutral";

/** Monochrome accent — white ink on black, no coloured brand tint. */
const INK_ACCENT_TOKENS: Partial<Record<AgentServerUICssVariableName, string>> =
  {
    "--oh-accent": "#ffffff",
    "--oh-accent-foreground": "#000000",
    "--oh-color-logo": "#ffffff",
  };

export const openhandsNeutral: ColorThemeDefinition = {
  label: "PANU Ink",
  appearance: "dark",
  scale: NEUTRAL_SCALE,
  // Each stop follows the same positional mapping as hero.ts:
  //   heroui-default-100 ← cool-grey-950 position ← neutral-950 (#000000)
  //   heroui-default-200 ← cool-grey-925 position ← neutral-900 (#181818)
  //   ...etc.
  heroui: NEUTRAL_HEROUI,
  tokens: INK_ACCENT_TOKENS,
};
