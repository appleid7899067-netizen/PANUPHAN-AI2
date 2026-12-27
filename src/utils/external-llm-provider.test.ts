import { describe, expect, it } from "vitest";
import {
  EXTERNAL_LLM_PRESETS,
  checkExternalBaseUrl,
  findExternalLlmPreset,
  toExternalModelId,
  uniqueProfileName,
} from "./external-llm-provider";

describe("toExternalModelId", () => {
  it("prepends the provider prefix once", () => {
    const openai = findExternalLlmPreset("openai");
    expect(toExternalModelId(openai, "gpt-4o-mini")).toBe("openai/gpt-4o-mini");
    expect(toExternalModelId(openai, "openai/gpt-4o-mini")).toBe(
      "openai/gpt-4o-mini",
    );
  });

  it("keeps a provider's own namespaced model ids intact", () => {
    const openrouter = findExternalLlmPreset("openrouter");
    expect(toExternalModelId(openrouter, "openai/gpt-4o-mini")).toBe(
      "openrouter/openai/gpt-4o-mini",
    );
  });

  it("returns an empty id for a blank model", () => {
    expect(toExternalModelId(findExternalLlmPreset("openai"), "   ")).toBe("");
  });
});

describe("checkExternalBaseUrl", () => {
  const custom = findExternalLlmPreset("custom");
  const openai = findExternalLlmPreset("openai");
  const ollama = findExternalLlmPreset("ollama");

  it("requires a URL for a custom external API", () => {
    expect(checkExternalBaseUrl(custom, "")).toBe("required");
    expect(checkExternalBaseUrl(custom, "https://llm.example.com/v1")).toBe(
      null,
    );
  });

  it("lets known providers fall back to their default endpoint", () => {
    expect(checkExternalBaseUrl(openai, "")).toBe(null);
  });

  it("rejects malformed URLs", () => {
    expect(checkExternalBaseUrl(custom, "not a url")).toBe("invalid");
    expect(checkExternalBaseUrl(custom, "api.example.com/v1")).toBe("invalid");
  });

  it("rejects plain HTTP to a remote host because the API key travels there", () => {
    expect(checkExternalBaseUrl(custom, "http://llm.example.com/v1")).toBe(
      "insecure",
    );
  });

  it("allows HTTP on loopback for local runtimes", () => {
    expect(checkExternalBaseUrl(ollama, "http://localhost:11434")).toBe(null);
    expect(checkExternalBaseUrl(ollama, "http://127.0.0.1:11434")).toBe(null);
    expect(checkExternalBaseUrl(ollama, "http://[::1]:11434")).toBe(null);
  });
});

describe("uniqueProfileName", () => {
  it("returns the base name when it is free", () => {
    expect(uniqueProfileName("gpt-4o-mini", new Set(["Default"]))).toBe(
      "gpt-4o-mini",
    );
  });

  it("suffixes a name that is already taken", () => {
    expect(
      uniqueProfileName(
        "gpt-4o-mini",
        new Set(["gpt-4o-mini", "gpt-4o-mini-2"]),
      ),
    ).toBe("gpt-4o-mini-3");
  });

  it("keeps the suffixed name within the 64 character limit", () => {
    const long = "a".repeat(64);
    const result = uniqueProfileName(long, new Set([long]));
    expect(result.length).toBeLessThanOrEqual(64);
    expect(result).toBe(`${"a".repeat(62)}-2`);
  });
});

describe("EXTERNAL_LLM_PRESETS", () => {
  it("keeps the custom external API as the first, default option", () => {
    expect(findExternalLlmPreset(undefined).id).toBe("custom");
    expect(EXTERNAL_LLM_PRESETS[0].requiresBaseUrl).toBe(true);
  });

  it("has unique ids", () => {
    const ids = EXTERNAL_LLM_PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
