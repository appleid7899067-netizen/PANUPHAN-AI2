import { describe, expect, it } from "vitest";
import {
  getProviderDefinition,
  isProviderId,
  listProviders,
} from "./provider-registry";

describe("provider registry", () => {
  it("registers the supported cloud and runtime providers", () => {
    expect(listProviders().map((provider) => provider.id)).toEqual([
      "openai",
      "anthropic",
      "google",
      "openrouter",
      "sandbase",
      "openai-compatible",
      "openhands",
      "cow",
    ]);
  });
  it("returns provider metadata", () => {
    expect(getProviderDefinition("openai").defaultBaseUrl).toBe(
      "https://api.openai.com/v1",
    );
    expect(getProviderDefinition("openhands").supportsModelListing).toBe(false);
  });
  it("validates provider identifiers", () => {
    expect(isProviderId("google")).toBe(true);
    expect(isProviderId("unknown")).toBe(false);
  });
});
