/**
 * Presets and pure helpers behind the "external API / other models" quick-add
 * flow. A preset only describes where the model runs: the LiteLLM prefix a
 * profile's `model` needs, the endpoint the provider exposes by default, and
 * whether the profile may leave credentials or the URL empty.
 */
export interface ExternalLlmProviderPreset {
  id: string;
  label: string;
  /** LiteLLM provider prefix prepended to the typed model id. */
  modelPrefix: string;
  /** Endpoint baked into the provider; "" when the user must supply one. */
  defaultBaseUrl: string;
  requiresBaseUrl: boolean;
  /** Local runtimes (Ollama) accept requests without an API key. */
  keyOptional: boolean;
  exampleModel: string;
}

export const CUSTOM_EXTERNAL_PROVIDER_ID = "custom";

export const EXTERNAL_LLM_PRESETS: readonly ExternalLlmProviderPreset[] = [
  {
    id: CUSTOM_EXTERNAL_PROVIDER_ID,
    label: "",
    // OpenAI-compatible endpoints (vLLM, LM Studio, gateways) speak the OpenAI
    // wire format, so LiteLLM reaches them through its `openai/` provider once
    // `base_url` points at the endpoint.
    modelPrefix: "openai",
    defaultBaseUrl: "",
    requiresBaseUrl: true,
    keyOptional: false,
    exampleModel: "gpt-4o-mini",
  },
  {
    id: "openai",
    label: "OpenAI",
    modelPrefix: "openai",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "gpt-4o-mini",
  },
  {
    id: "anthropic",
    label: "Anthropic",
    modelPrefix: "anthropic",
    defaultBaseUrl: "https://api.anthropic.com",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "claude-sonnet-4-5",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    modelPrefix: "gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "gemini-2.5-flash",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    modelPrefix: "openrouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "openai/gpt-4o-mini",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    modelPrefix: "deepseek",
    defaultBaseUrl: "https://api.deepseek.com",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "deepseek-chat",
  },
  {
    id: "xai",
    label: "xAI",
    modelPrefix: "xai",
    defaultBaseUrl: "https://api.x.ai/v1",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "grok-4",
  },
  {
    id: "groq",
    label: "Groq",
    modelPrefix: "groq",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    requiresBaseUrl: false,
    keyOptional: false,
    exampleModel: "llama-3.3-70b-versatile",
  },
  {
    id: "ollama",
    label: "Ollama",
    modelPrefix: "ollama",
    defaultBaseUrl: "http://localhost:11434",
    requiresBaseUrl: false,
    keyOptional: true,
    exampleModel: "qwen2.5-coder",
  },
];

export const findExternalLlmPreset = (
  id: string | null | undefined,
): ExternalLlmProviderPreset =>
  EXTERNAL_LLM_PRESETS.find((preset) => preset.id === id) ??
  EXTERNAL_LLM_PRESETS[0];

/** The model id a profile should save: always prefixed once, never twice. */
export function toExternalModelId(
  preset: ExternalLlmProviderPreset,
  model: string,
): string {
  const trimmed = model.trim();
  if (!trimmed) return "";
  const prefix = `${preset.modelPrefix}/`;
  return trimmed.startsWith(prefix) ? trimmed : `${prefix}${trimmed}`;
}

export type ExternalBaseUrlProblem = "required" | "invalid" | "insecure";

const LOOPBACK_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The profile carries an API key that the agent server will send to this URL,
 * so a remote endpoint must be HTTPS. Plain HTTP is only tolerated on the
 * loopback interface, where the traffic never leaves the machine.
 */
export function checkExternalBaseUrl(
  preset: ExternalLlmProviderPreset,
  raw: string,
): ExternalBaseUrlProblem | null {
  const trimmed = raw.trim();
  if (!trimmed) return preset.requiresBaseUrl ? "required" : null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return "invalid";
  }
  if (url.protocol === "https:") return null;
  if (url.protocol === "http:" && LOOPBACK_HOSTNAMES.has(url.hostname)) {
    return null;
  }
  return "insecure";
}

const PROFILE_NAME_MAX_LENGTH = 64;

/**
 * A derived name that does not collide with an existing profile. User-typed
 * names are validated by the caller instead — only auto-derived names land
 * here, where silently suffixing is friendlier than blocking the save.
 */
export function uniqueProfileName(
  base: string,
  existing: ReadonlySet<string>,
): string {
  if (!existing.has(base)) return base;
  for (let index = 2; index < 1000; index += 1) {
    const suffix = `-${index}`;
    const stem = base
      .slice(0, PROFILE_NAME_MAX_LENGTH - suffix.length)
      .replace(/[._-]+$/, "");
    const candidate = `${stem}${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return base;
}
