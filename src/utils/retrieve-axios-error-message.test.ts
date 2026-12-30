import { describe, expect, it } from "vitest";
import i18n from "#/i18n";
import { I18nKey } from "#/i18n/declaration";
import { retrieveAxiosErrorMessage } from "./retrieve-axios-error-message";

describe("retrieveAxiosErrorMessage", () => {
  it("localizes connection failures instead of the canonical English text", () => {
    expect(retrieveAxiosErrorMessage(new Error("Failed to fetch"))).toBe(
      i18n.t(I18nKey.ERROR$CORS_OR_NETWORK),
    );
    expect(
      retrieveAxiosErrorMessage(
        new Error(
          "Request failed: NetworkError when attempting to fetch resource",
        ),
      ),
    ).toBe(i18n.t(I18nKey.ERROR$CORS_OR_NETWORK));
  });

  it("localizes backend request timeouts", () => {
    expect(
      retrieveAxiosErrorMessage(new Error("Request timeout after 5000ms")),
    ).toBe(i18n.t(I18nKey.ERROR$BACKEND_REQUEST_TIMEOUT));
  });

  it("passes ordinary server errors through untouched", () => {
    expect(retrieveAxiosErrorMessage(new Error("Invalid API key"))).toBe(
      "Invalid API key",
    );
  });

  it("returns an empty string when there is nothing to show", () => {
    expect(retrieveAxiosErrorMessage(null)).toBe("");
    expect(retrieveAxiosErrorMessage(undefined)).toBe("");
  });
});
