import { useMutation, useQueryClient } from "@tanstack/react-query";
import AgentServerConversationService from "#/api/conversation-service/agent-server-conversation-service.api";
import { invalidateConversationQueries } from "./conversation-mutation-utils";
import { REASONING_SESSION_RUNTIME_QUERY_KEY } from "#/hooks/query/use-reasoning-session-effort";

interface SwitchReasoningEffortVars {
  conversationId: string;
  /** Effort value to apply; null clears the session override (agent default). */
  effort: string | null;
  /** Cloud only: runtime host of the conversation's sandbox. */
  conversationUrl?: string | null;
  sessionApiKey?: string | null;
}

/**
 * Native counterpart of `useSwitchAcpEffort`: switches the reasoning effort
 * of an open native conversation live via the agent-server's
 * `switch_reasoning_effort` endpoint. Unlike the ACP pickers there is no
 * home-page variant — the launch default stays `llm.reasoning_effort` in
 * settings — so this hook is live-conversation only.
 */
export const useSwitchReasoningEffort = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      conversationId,
      effort,
      conversationUrl,
      sessionApiKey,
    }: SwitchReasoningEffortVars) =>
      AgentServerConversationService.switchReasoningEffort(
        conversationId,
        effort,
        { conversationUrl, sessionApiKey },
      ),
    onSuccess: (_data, { conversationId }) => {
      invalidateConversationQueries(queryClient, conversationId);
      queryClient.invalidateQueries({
        queryKey: [REASONING_SESSION_RUNTIME_QUERY_KEY, conversationId],
      });
    },
    // No meta.disableToast / onError, matching useSwitchAcpEffort: the global
    // mutation error toast reports a refused switch (e.g. a cloud sandbox
    // that is not running) instead of swallowing it.
  });
};
