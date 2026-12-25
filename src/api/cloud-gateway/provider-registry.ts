export type ProviderId =
  | "openai"
  | "anthropic"
  | "google"
  | "openrouter"
  | "sandbase"
  | "openai-compatible"
  | "openhands"
  | "cow";

export interface ProviderDefinition {
  id: ProviderId;
  name: string;
  category: "hosted" | "gateway" | "compatible" | "runtime";
  supportsModelListing: boolean;
  defaultBaseUrl?: string;
  credentialPrefix: string;
}

export const PROVIDER_REGISTRY: readonly ProviderDefinition[] = [
  {
    id: "openai",
    name: "OpenAI",
    category: "hosted",
    supportsModelListing: true,
    defaultBaseUrl: "https://api.openai.com/v1",
    credentialPrefix: "PANUPHAN_CLOUD_OPENAI",
  },
  {
    id: "anthropic",
    name: "Anthropic",
    category: "hosted",
    supportsModelListing: true,
    defaultBaseUrl: "https://api.anthropic.com/v1",
    credentialPrefix: "PANUPHAN_CLOUD_ANTHROPIC",
  },
  {
    id: "google",
    name: "Google Gemini",
    category: "hosted",
    supportsModelListing: true,
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    credentialPrefix: "PANUPHAN_CLOUD_GOOGLE",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    category: "gateway",
    supportsModelListing: true,
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    credentialPrefix: "PANUPHAN_CLOUD_OPENROUTER",
  },
  {
    id: "sandbase",
    name: "Sandbase",
    category: "gateway",
    supportsModelListing: true,
    defaultBaseUrl: "https://api.sandbase.ai/v1",
    credentialPrefix: "PANUPHAN_CLOUD_SANDBASE",
  },
  {
    id: "openai-compatible",
    name: "OpenAI-compatible",
    category: "compatible",
    supportsModelListing: true,
    credentialPrefix: "PANUPHAN_CLOUD_OPENAI_COMPATIBLE",
  },
  {
    id: "openhands",
    name: "OpenHands",
    category: "runtime",
    supportsModelListing: false,
    credentialPrefix: "PANUPHAN_CLOUD_OPENHANDS",
  },
  {
    id: "cow",
    name: "CowAgent",
    category: "runtime",
    supportsModelListing: false,
    credentialPrefix: "PANUPHAN_CLOUD_COW",
  },
] as const;

export function getProviderDefinition(
  provider: ProviderId,
): ProviderDefinition {
  const definition = PROVIDER_REGISTRY.find((item) => item.id === provider);
  if (!definition) throw new Error(`Unsupported provider: ${provider}`);
  return definition;
}

export function isProviderId(value: string): value is ProviderId {
  return PROVIDER_REGISTRY.some((provider) => provider.id === value);
}

export function listProviders(): readonly ProviderDefinition[] {
  return PROVIDER_REGISTRY;
}
