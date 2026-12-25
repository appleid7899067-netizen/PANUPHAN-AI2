// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAIN_BOT } from "./bot";

const catalog = JSON.parse(
  readFileSync(new URL("../i18n/translation.json", import.meta.url), "utf8"),
) as Record<string, Record<string, string>>;

describe("MAIN_BOT", () => {
  it("is ภาณุ, never the retired working title", () => {
    expect(MAIN_BOT.name).toBe("ภาณุ");
    expect(MAIN_BOT.name).not.toMatch(/Nova|Agent Canvas|PANU AI/);
  });

  it("greets in every supported locale and always names itself", () => {
    const greeting = catalog["BOT$PANU_AI_GREETING"];

    expect(Object.keys(greeting)).toHaveLength(17);
    expect(greeting.th).toBe(
      "สวัสดีครับ ผมภาณุ — พูดไม่เก่ง แต่โค้ดเขียนจบก่อนกาแฟหมดแก้ว",
    );
    expect(greeting.en).toBe(
      "Hi, I'm ภาณุ, your main assistant at PANUPHAN AI — ready to build something great with you.",
    );

    for (const [locale, text] of Object.entries(greeting)) {
      expect(text, locale).toContain(MAIN_BOT.name);
    }
  });
});
