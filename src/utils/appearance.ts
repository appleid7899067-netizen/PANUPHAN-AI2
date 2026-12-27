import panuphanPoster from "#/assets/branding/panuphan-cockpit.webp";
import { COLOR_THEMES, getActiveColorTheme } from "#/themes/color-themes";

export type FontKey =
  | "system"
  | "inter"
  | "noto-sans-thai"
  | "ibm-plex-sans-thai"
  | "sarabun"
  | "kanit"
  | "prompt"
  | "mitr"
  | "chakra-petch"
  | "k2d"
  | "jetbrains-mono";

export type WallpaperKey =
  "none" | "nova" | "aurora" | "nebula" | "grid" | "glow" | "custom";

export interface FontOption {
  key: FontKey;
  label: string;
  stack: string;
}

export interface WallpaperOption {
  key: WallpaperKey;
  label: string;
  /** Image layer(s) only — a color here would invalidate background-image. */
  background: string;
  color?: string;
  size?: string;
}

export type StreamingStyleKey =
  "fade" | "caret" | "typewriter" | "shimmer" | "glow" | "none";

export interface StreamingStyleOption {
  key: StreamingStyleKey;
  label: string;
  /** Fade each word in as the reply grows. */
  revealWords: boolean;
  /** Blink a caret at the end of the reply (drawn in CSS). */
  caret: boolean;
}

export const FONT_STORAGE_KEY = "novaagent.font";
export const WALLPAPER_STORAGE_KEY = "novaagent.wallpaper";
export const WALLPAPER_CUSTOM_URL_STORAGE_KEY = "novaagent.wallpaper.customUrl";
export const STREAMING_STYLE_STORAGE_KEY = "novaagent.streamingStyle";

/** Fired on `window` whenever the streaming style changes. */
export const STREAMING_STYLE_EVENT = "novaagent:streaming-style";

export const AVAILABLE_FONTS: readonly FontOption[] = [
  {
    key: "system",
    label: "System default",
    stack:
      '-apple-system, "SF Pro", BlinkMacSystemFont, "Segoe UI", "Roboto", "Helvetica Neue", "Leelawadee UI", Tahoma, "Noto Sans Thai", sans-serif',
  },
  {
    key: "inter",
    label: "Inter",
    stack: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
  },
  {
    key: "noto-sans-thai",
    label: "Noto Sans Thai",
    stack:
      '"Noto Sans Thai", "Leelawadee UI", Tahoma, "Noto Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "ibm-plex-sans-thai",
    label: "IBM Plex Sans Thai",
    stack:
      '"IBM Plex Sans Thai", "IBM Plex Sans", "Leelawadee UI", Tahoma, ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "sarabun",
    label: "Sarabun",
    stack: '"Sarabun", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "kanit",
    label: "Kanit",
    stack: '"Kanit", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "prompt",
    label: "Prompt",
    stack: '"Prompt", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "mitr",
    label: "Mitr",
    stack: '"Mitr", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "chakra-petch",
    label: "Chakra Petch",
    stack:
      '"Chakra Petch", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "k2d",
    label: "K2D",
    stack: '"K2D", "Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: "jetbrains-mono",
    label: "JetBrains Mono",
    stack:
      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
] as const;

export const AVAILABLE_WALLPAPERS: readonly WallpaperOption[] = [
  { key: "none", label: "None", background: "none" },
  {
    key: "nova",
    label: "PANUPHAN AI (default)",
    // The launch poster doubles as the app backdrop; the scrim keeps the shell
    // readable on top of the artwork.
    background: `linear-gradient(rgba(4, 8, 18, 0.58), rgba(4, 8, 18, 0.74)), url("${panuphanPoster}")`,
    color: "#04070f",
  },
  {
    key: "aurora",
    label: "Aurora",
    background:
      "radial-gradient(1000px 600px at 18% -5%, rgba(139, 92, 246, 0.45), transparent 60%), radial-gradient(900px 520px at 85% 8%, rgba(34, 211, 238, 0.3), transparent 60%)",
    color: "#07080b",
  },
  {
    key: "nebula",
    label: "Nebula",
    background:
      "radial-gradient(800px 520px at 8% 12%, rgba(236, 72, 153, 0.35), transparent 62%), radial-gradient(760px 520px at 92% 26%, rgba(99, 102, 241, 0.42), transparent 62%)",
    color: "#08070c",
  },
  {
    key: "grid",
    label: "Grid",
    background:
      "linear-gradient(rgba(255, 255, 255, 0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.07) 1px, transparent 1px)",
    color: "#07080b",
    size: "32px 32px, 32px 32px",
  },
  {
    key: "glow",
    label: "Top glow",
    background:
      "radial-gradient(1200px 700px at 50% -25%, rgba(139, 92, 246, 0.5), transparent 70%)",
    color: "#07080b",
  },
  { key: "custom", label: "Custom image URL…", background: "none" },
] as const;

export const AVAILABLE_STREAMING_STYLES: readonly StreamingStyleOption[] = [
  { key: "fade", label: "Fade in words", revealWords: true, caret: false },
  { key: "caret", label: "Fade in + caret", revealWords: true, caret: true },
  { key: "typewriter", label: "Typewriter", revealWords: false, caret: true },
  { key: "shimmer", label: "Shimmer", revealWords: false, caret: false },
  { key: "glow", label: "Glow", revealWords: true, caret: false },
  {
    key: "none",
    label: "Instant (no animation)",
    revealWords: false,
    caret: false,
  },
] as const;

const isBrowser = () => typeof window !== "undefined";

function readStorage(key: string): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string | null) {
  if (!isBrowser()) return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode, quota); appearance is cosmetic.
  }
}

export function isSafeImageUrl(value: string): boolean {
  const url = value.trim();
  if (!url) return false;
  if (/^(https?:\/\/|\/|\.\/)/i.test(url)) return true;
  return /^data:image\/(png|jpe?g|gif|webp|avif|svg\+xml);/i.test(url);
}

export function readPersistedFont(): FontKey {
  const stored = readStorage(FONT_STORAGE_KEY);
  return AVAILABLE_FONTS.some((font) => font.key === stored)
    ? (stored as FontKey)
    : "system";
}

export function readPersistedWallpaper(): WallpaperKey {
  const stored = readStorage(WALLPAPER_STORAGE_KEY);
  return AVAILABLE_WALLPAPERS.some((wallpaper) => wallpaper.key === stored)
    ? (stored as WallpaperKey)
    : "nova";
}

export function readPersistedWallpaperUrl(): string {
  return readStorage(WALLPAPER_CUSTOM_URL_STORAGE_KEY) ?? "";
}

export function readPersistedStreamingStyle(): StreamingStyleKey {
  const stored = readStorage(STREAMING_STYLE_STORAGE_KEY);
  return AVAILABLE_STREAMING_STYLES.some((style) => style.key === stored)
    ? (stored as StreamingStyleKey)
    : "fade";
}

export function resolveStreamingStyle(
  key: StreamingStyleKey,
): StreamingStyleOption {
  return (
    AVAILABLE_STREAMING_STYLES.find((style) => style.key === key) ??
    AVAILABLE_STREAMING_STYLES[0]
  );
}

export function setStreamingStyle(key: StreamingStyleKey) {
  writeStorage(STREAMING_STYLE_STORAGE_KEY, key);
  applyAppearance();
  if (!isBrowser()) return;
  // The chat is already mounted and reads the style from this event, so the
  // change lands without a reload.
  window.dispatchEvent(new Event(STREAMING_STYLE_EVENT));
}

export function setFont(key: FontKey) {
  writeStorage(FONT_STORAGE_KEY, key);
  applyAppearance();
}

export function setWallpaper(key: WallpaperKey, customUrl?: string) {
  writeStorage(WALLPAPER_STORAGE_KEY, key);
  if (customUrl !== undefined) {
    writeStorage(
      WALLPAPER_CUSTOM_URL_STORAGE_KEY,
      customUrl.trim() ? customUrl.trim() : null,
    );
  }
  applyAppearance();
}

export function resolveWallpaperBackground(
  key: WallpaperKey,
  customUrl: string,
  appearance: "dark" | "light" = "dark",
): { background: string; color?: string; size?: string } {
  if (key === "custom") {
    if (!isSafeImageUrl(customUrl)) return { background: "none" };
    const image = `url("${customUrl.trim().replace(/"/g, "%22")}")`;
    // Photos have arbitrary brightness; a fixed scrim keeps UI text legible.
    return {
      background: `linear-gradient(rgba(6, 8, 12, 0.45), rgba(6, 8, 12, 0.65)), ${image}`,
      color: "transparent",
    };
  }
  const preset = AVAILABLE_WALLPAPERS.find((item) => item.key === key);
  return {
    background: preset?.background ?? "none",
    // The presets carry a dark base colour; under a light palette that would
    // leave the shell dark, so let the palette paint the base instead.
    color: appearance === "light" ? "var(--oh-color-base)" : preset?.color,
    size: preset?.size,
  };
}

/**
 * Applies the persisted font and wallpaper to the document. Called on boot and
 * whenever the appearance settings change.
 */
// The default UI font is the system stack, so a Google Fonts stylesheet is
// requested only when a web font is actually chosen in Settings — and only
// for that one family, so offering many choices costs nothing until picked.
const FONT_GOOGLE_FAMILIES: Partial<Record<FontKey, string>> = {
  inter: "Inter:wght@400;500;600;700",
  "noto-sans-thai": "Noto+Sans+Thai:wght@400;500;600;700",
  "ibm-plex-sans-thai": "IBM+Plex+Sans+Thai:wght@400;500;600;700",
  sarabun: "Sarabun:wght@400;500;600;700",
  kanit: "Kanit:wght@400;500;600;700",
  prompt: "Prompt:wght@400;500;600;700",
  mitr: "Mitr:wght@300;400;500;600",
  "chakra-petch": "Chakra+Petch:wght@400;500;600;700",
  k2d: "K2D:wght@400;500;600;700",
  "jetbrains-mono": "JetBrains+Mono:wght@400;500",
};
const WEB_FONTS_LINK_ID = "nova-web-fonts";

function ensureWebFontsLoaded(font: FontKey) {
  const family = FONT_GOOGLE_FAMILIES[font];
  if (!family) return;
  const href = `https://fonts.googleapis.com/css2?family=${family}&display=swap`;
  const existing = document.getElementById(
    WEB_FONTS_LINK_ID,
  ) as HTMLLinkElement | null;
  if (existing) {
    // Switching fonts repoints the same link at the new family only.
    if (existing.href !== href) existing.href = href;
    return;
  }
  const link = document.createElement("link");
  link.id = WEB_FONTS_LINK_ID;
  link.rel = "stylesheet";
  link.href = href;
  document.head.appendChild(link);
}

export function applyAppearance() {
  if (!isBrowser()) return;
  const root = document.documentElement;

  const font = readPersistedFont();
  const stack =
    AVAILABLE_FONTS.find((option) => option.key === font)?.stack ??
    AVAILABLE_FONTS[0].stack;
  root.dataset.novaFont = font;
  ensureWebFontsLoaded(font);
  root.style.setProperty("--nova-font-ui", stack);

  root.dataset.novaStreaming = readPersistedStreamingStyle();

  const wallpaper = readPersistedWallpaper();
  const { background, color, size } = resolveWallpaperBackground(
    wallpaper,
    readPersistedWallpaperUrl(),
    COLOR_THEMES[getActiveColorTheme()].appearance,
  );

  if (wallpaper === "none" || background === "none") {
    delete root.dataset.novaWallpaper;
    root.style.removeProperty("--nova-wallpaper");
    root.style.removeProperty("--nova-wallpaper-size");
    root.style.removeProperty("--nova-wallpaper-color");
    return;
  }

  root.dataset.novaWallpaper = wallpaper;
  root.style.setProperty("--nova-wallpaper", background);
  root.style.setProperty("--nova-wallpaper-size", size ?? "cover");
  root.style.setProperty("--nova-wallpaper-color", color ?? "transparent");
}
