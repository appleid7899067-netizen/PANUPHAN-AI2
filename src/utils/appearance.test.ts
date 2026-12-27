import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AVAILABLE_FONTS,
  AVAILABLE_WALLPAPERS,
  FONT_STORAGE_KEY,
  STREAMING_STYLE_EVENT,
  STREAMING_STYLE_STORAGE_KEY,
  WALLPAPER_CUSTOM_URL_STORAGE_KEY,
  WALLPAPER_STORAGE_KEY,
  applyAppearance,
  isSafeImageUrl,
  readPersistedFont,
  readPersistedStreamingStyle,
  readPersistedWallpaper,
  resolveStreamingStyle,
  resolveWallpaperBackground,
  setFont,
  setStreamingStyle,
  setWallpaper,
} from "./appearance";
import { applyColorTheme } from "#/themes/color-themes";

const root = () => document.documentElement;

describe("appearance", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete root().dataset.novaFont;
    delete root().dataset.novaWallpaper;
    delete root().dataset.novaStreaming;
    root().removeAttribute("style");
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it("falls back to the system font for missing or unknown values", () => {
    expect(readPersistedFont()).toBe("system");

    window.localStorage.setItem(FONT_STORAGE_KEY, "comic-sans");
    expect(readPersistedFont()).toBe("system");
  });

  it("persists and applies a font choice", () => {
    const option = AVAILABLE_FONTS.find(
      (font) => font.key === "noto-sans-thai",
    )!;
    setFont(option.key);

    expect(window.localStorage.getItem(FONT_STORAGE_KEY)).toBe(option.key);
    expect(root().dataset.novaFont).toBe(option.key);
    expect(root().style.getPropertyValue("--nova-font-ui")).toBe(option.stack);
  });

  it("offers extra Thai-friendly font families", () => {
    const keys = AVAILABLE_FONTS.map((font) => font.key);
    for (const key of ["kanit", "prompt", "mitr", "chakra-petch", "k2d"]) {
      expect(keys).toContain(key);
    }
  });

  it("loads only the chosen web font family and repoints on switch", () => {
    setFont("kanit");

    const link = document.getElementById(
      "nova-web-fonts",
    ) as HTMLLinkElement | null;
    expect(link).not.toBeNull();
    expect(link!.href).toContain("family=Kanit");
    expect(link!.href).not.toContain("family=Inter");

    setFont("prompt");

    expect(link!.href).toContain("family=Prompt");
    expect(link!.href).not.toContain("Kanit");

    link!.remove();
  });

  it("defaults the wallpaper to the PANUPHAN AI preset and ignores unknown presets", () => {
    expect(readPersistedWallpaper()).toBe("nova");

    window.localStorage.setItem(WALLPAPER_STORAGE_KEY, "tropical");
    expect(readPersistedWallpaper()).toBe("nova");
  });

  it("applies a preset wallpaper and clears it when set back to none", () => {
    setWallpaper("aurora");

    expect(root().dataset.novaWallpaper).toBe("aurora");
    expect(root().style.getPropertyValue("--nova-wallpaper")).toContain(
      "radial-gradient",
    );

    setWallpaper("none");

    expect(root().dataset.novaWallpaper).toBeUndefined();
    expect(root().style.getPropertyValue("--nova-wallpaper")).toBe("");
  });

  it("keeps preset colors out of the background-image layer", () => {
    for (const preset of AVAILABLE_WALLPAPERS) {
      if (preset.background === "none") continue;
      // A color in the image list makes the whole declaration invalid.
      expect(preset.background).not.toMatch(/#[0-9a-f]{3,8}\s*$/i);
      expect(preset.color).toMatch(/^#/);
    }
  });

  it("lets a light palette paint the wallpaper base instead of the dark preset", () => {
    expect(resolveWallpaperBackground("aurora", "", "dark").color).toBe(
      AVAILABLE_WALLPAPERS.find((preset) => preset.key === "aurora")!.color,
    );
    expect(resolveWallpaperBackground("aurora", "", "light").color).toBe(
      "var(--oh-color-base)",
    );

    applyColorTheme("light-plus");
    setWallpaper("aurora");
    expect(root().style.getPropertyValue("--nova-wallpaper-color")).toBe(
      "var(--oh-color-base)",
    );

    applyColorTheme("openhands-neutral");
    applyAppearance();
    expect(root().style.getPropertyValue("--nova-wallpaper-color")).toMatch(
      /^#/,
    );
  });

  it("only accepts http(s), local and image data URLs", () => {
    expect(isSafeImageUrl("https://example.com/bg.jpg")).toBe(true);
    expect(isSafeImageUrl("/assets/bg.png")).toBe(true);
    expect(isSafeImageUrl("data:image/png;base64,AAAA")).toBe(true);

    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("data:text/html,<script>")).toBe(false);
    expect(isSafeImageUrl("")).toBe(false);
  });

  it("ignores an unsafe custom wallpaper URL", () => {
    window.localStorage.setItem(
      WALLPAPER_CUSTOM_URL_STORAGE_KEY,
      "javascript:alert(1)",
    );
    setWallpaper("custom");

    expect(root().dataset.novaWallpaper).toBeUndefined();
    expect(resolveWallpaperBackground("custom", "javascript:alert(1)")).toEqual(
      {
        background: "none",
      },
    );
  });

  it("uses a valid custom wallpaper URL", () => {
    setWallpaper("custom", "https://example.com/wall.jpg");
    applyAppearance();

    expect(window.localStorage.getItem(WALLPAPER_CUSTOM_URL_STORAGE_KEY)).toBe(
      "https://example.com/wall.jpg",
    );
    expect(root().dataset.novaWallpaper).toBe("custom");
    expect(root().style.getPropertyValue("--nova-wallpaper")).toBe(
      'linear-gradient(rgba(6, 8, 12, 0.45), rgba(6, 8, 12, 0.65)), url("https://example.com/wall.jpg")',
    );
  });
  it("defaults the streaming style to fade and ignores unknown values", () => {
    expect(readPersistedStreamingStyle()).toBe("fade");

    window.localStorage.setItem(STREAMING_STYLE_STORAGE_KEY, "confetti");
    expect(readPersistedStreamingStyle()).toBe("fade");
  });

  it("persists a streaming style, applies it, and tells the chat", () => {
    const listener = vi.fn();
    window.addEventListener(STREAMING_STYLE_EVENT, listener);

    setStreamingStyle("typewriter");

    window.removeEventListener(STREAMING_STYLE_EVENT, listener);
    expect(window.localStorage.getItem(STREAMING_STYLE_STORAGE_KEY)).toBe(
      "typewriter",
    );
    expect(root().dataset.novaStreaming).toBe("typewriter");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("maps every streaming style to the flags the chat reads", () => {
    expect(resolveStreamingStyle("fade")).toMatchObject({
      revealWords: true,
      caret: false,
    });
    expect(resolveStreamingStyle("typewriter")).toMatchObject({
      revealWords: false,
      caret: true,
    });
    expect(resolveStreamingStyle("none")).toMatchObject({
      revealWords: false,
      caret: false,
    });
  });
});
