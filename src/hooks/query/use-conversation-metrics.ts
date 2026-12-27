import { useQuery } from "@tanstack/react-query";
import AgentServerConversationService from "#/api/conversation-service/agent-server-conversation-service.api";
import { useActiveBackend } from "#/contexts/active-backend-context";
import { getCombinedMetrics } from "#/utils/conversation-metrics";
import type { MetricsSnapshot } from "#/api/conversation-service/agent-server-conversation-service.types";

export const useConversationMetrics = (
  conversationId: string | null | undefined,
  conversationUrl: string | null | undefined,
  sessionApiKey: string | null | undefined,
  enabled: boolean = true,
): {
  data: MetricsSnapshot | undefined;
  maxBudget: number | null;
  isLoading: boolean;
  error: unknown;
} => {
  const { backend } = useActiveBackend();
  const runtimeEndpointReady =
    backend.kind !== "cloud" || Boolean(conversationUrl);

  const query = useQuery({
    queryKey: [
      "conversation-metrics",
      conversationId,
      conversationUrl,
      sessionApiKey,
    ],
    queryFn: async () => {
      if (!conversationId) throw new Error("Conversation ID is required");
      const conversationInfo =
        await AgentServerConversationService.getRuntimeConversation(
          conversationId,
          conversationUrl,
          sessionApiKey,
        );
      return {
        metrics: getCombinedMetrics(conversationInfo),
        maxBudget: conversationInfo.max_budget_per_run ?? null,
      };
    },
    // conversation_url is only set for cloud conversations; local ones are
    // served by the ConversationClient fallback in getRuntimeConversation.
    // Gating local on it left local conversations with no REST snapshot at all
    // (zeros after a page reload until live WS metrics arrived). Cloud must
    // wait for the per-conversation runtime URL; otherwise the typed client has
    // no local backend to fall back to and throws "No backend is configured".
    enabled: enabled && !!conversationId && runtimeEndpointReady,
    staleTime: 1000 * 30,
    gcTime: 1000 * 60 * 5,
    refetchInterval: 1000 * 30,
    retry: false,
    // Background poll for a meter, not a user action: a failed poll keeps
    // the last metrics on screen and the next interval recovers on its own.
    // Without this, one tunnel blip every ~30s pops a "Disconnected" toast
    // over an otherwise healthy chat.
    meta: { disableToast: true },
  });

  return {
    data: query.data?.metrics,
    maxBudget: query.data?.maxBudget ?? null,
    isLoading: query.isLoading,
    error: query.error,
  };
};
