import { afterEach, describe, expect, it, vi } from "vitest";

// Locale loading is not what this suite covers; keep i18next's http backend
// off the network so only language resolution is exercised.
vi.mock("i18next-http-backend", () => ({
  default: {
    type: "backend",
    init: () => undefined,
    read: (
      _language: string,
      _namespace: string,
      callback: (error: Error | null, data: object) => void,
    ) => callback(null, {}),
  },
}));

async function languageFor(browserLocale: string, stored?: string) {
  vi.stubGlobal("navigator", {
    ...navigator,
    language: browserLocale,
    languages: [browserLocale],
  });
  if (stored) localStorage.setItem("i18nextLng", stored);

  const { createAgentServerI18n, waitForI18n } = await import("../../src/i18n");
  const instance = createAgentServerI18n();
  await waitForI18n(instance);

  return instance.language;
}

describe("browser locale resolution", () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("loads Thai for a Thai regional locale", async () => {
    expect(await languageFor("th-TH")).toBe("th");
  });

  it("keeps the regional Chinese bundle instead of falling back to English", async () => {
    expect(await languageFor("zh-CN")).toBe("zh-CN");
  });

  it("falls back to English for a language we do not ship", async () => {
    expect(await languageFor("sv-SE")).toBe("en");
  });

  it("keeps an explicit language selection ahead of the browser locale", async () => {
    expect(await languageFor("th-TH", "ja")).toBe("ja");
  });
});
