import { useQuery } from "@tanstack/react-query";
import { listProviderModels } from "#/api/cloud-gateway/provider-adapters";
import type { LLMModel } from "#/api/config-service/config-service.types";

export interface UseLiveEndpointModelsParams {
  apiKey?: string;
  baseUrl?: string;
  /** Provider label used when mapping into LLMModel rows. */
  providerHint?: string | null;
  /** Debounce window is handled by the query key + staleTime; enable when both are set. */
  enabled?: boolean;
}

function isUsableBaseUrl(baseUrl: string): boolean {
  const trimmed = baseUrl.trim();
  if (!trimmed) return false;
  try {
    const url = new URL(trimmed);
    const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (url.protocol === "https:") return true;
    if (url.protocol === "http:" && local) return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Live model discovery for a user-supplied OpenAI-compatible endpoint.
 * Calls GET {baseUrl}/models with the given API key and maps the result
 * into the same LLMModel shape used by the catalog-backed selectors.
 */
function fingerprintApiKey(value: string): string {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 33) ^ value.charCodeAt(i);
  }
  return `k${(hash >>> 0).toString(36)}`;
}

export function useLiveEndpointModels({
  apiKey,
  baseUrl,
  providerHint,
  enabled = true,
}: UseLiveEndpointModelsParams) {
  const trimmedKey = apiKey?.trim() ?? "";
  const trimmedUrl = baseUrl?.trim() ?? "";
  const canFetch =
    enabled && trimmedKey.length > 0 && isUsableBaseUrl(trimmedUrl);

  // eslint-disable-next-line query/exhaustive-deps -- queryKey carries a fingerprint of trimmedKey instead of the raw secret
  return useQuery({
    // Fingerprint the key in the query key: changing the key must refetch,
    // but the raw secret should not end up in cache keys/devtools.
    queryKey: [
      "live-endpoint-models",
      trimmedUrl,
      trimmedKey ? fingerprintApiKey(trimmedKey) : "",
    ],
    queryFn: async (): Promise<LLMModel[]> => {
      const models = await listProviderModels({
        provider: "openai-compatible",
        apiKey: trimmedKey,
        baseUrl: trimmedUrl,
      });
      const provider = providerHint?.trim() || "openai-compatible";
      return models.map((m) => ({
        provider,
        name: m.id,
        verified: true,
        free: false,
        default: false,
      }));
    },
    enabled: canFetch,
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: 1,
  });
}
