import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const INDEX_CSS = readFileSync(resolve("src/index.css"), "utf8");

describe("wallpaper panel surfaces", () => {
  it("keeps marked panels translucent only while a wallpaper is active", () => {
    const rule =
      /html\[data-nova-wallpaper\]\s*\[data-agent-server-ui\]\s*\[data-nova-panel\]\s*\{([^}]*)\}/.exec(
        INDEX_CSS,
      );

    expect(rule).not.toBeNull();
    const body = rule![1];
    expect(body).toContain("background-color: color-mix(");
    expect(body).toContain("transparent");
    // The blur repainted the full-screen artwork behind every panel and made
    // scrolling heavy on weak GPUs, so translucency is the whole treatment.
    expect(body).not.toContain("backdrop-filter");
  });

  it("leaves panels opaque when the wallpaper is off", () => {
    // The rule must stay behind the wallpaper attribute, otherwise the chat
    // reads washed out against the plain theme background.
    const unscoped = /^\s*\[data-nova-panel\]\s*\{/m.test(INDEX_CSS);

    expect(unscoped).toBe(false);
  });
});
