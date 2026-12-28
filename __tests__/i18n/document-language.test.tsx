import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DocumentLanguage } from "#/root";
import { createAgentServerI18n, getI18n, setI18n, waitForI18n } from "#/i18n";

// Locale loading is not what this suite covers; keep i18next's http backend
// off the network so only the document attribute is exercised.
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

async function mountWithLanguage(language: string) {
  const instance = createAgentServerI18n();
  await waitForI18n(instance);
  await instance.changeLanguage(language);
  setI18n(instance);
  return render(<DocumentLanguage />);
}

describe("document language", () => {
  afterEach(() => {
    setI18n(null);
    document.documentElement.lang = "en";
    localStorage.clear();
  });

  it("labels the document with the language actually rendered", async () => {
    document.documentElement.lang = "en";

    await mountWithLanguage("th");

    expect(document.documentElement.lang).toBe("th");
  });

  it("follows a language change made while the app is open", async () => {
    const { unmount } = await mountWithLanguage("en");
    document.documentElement.lang = "en";

    await act(() => getI18n().changeLanguage("ja"));
    expect(document.documentElement.lang).toBe("ja");

    unmount();
    await act(() => getI18n().changeLanguage("en"));
    expect(document.documentElement.lang).toBe("ja");
  });
});
