import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import AgentServerConversationService from "#/api/conversation-service/agent-server-conversation-service.api";
import type { AppConversation } from "#/api/conversation-service/agent-server-conversation-service.types";
import { useActiveBackend } from "#/contexts/active-backend-context";
import type { ACPEffortChoice } from "#/constants/acp-providers";

const NO_EFFORTS: ACPEffortChoice[] = [];

/** Query-key prefix of a native conversation's cloud runtime effort read-back. */
export const REASONING_SESSION_RUNTIME_QUERY_KEY = "reasoning-session-runtime";

/**
 * How many times the cloud runtime read-back polls before giving up. A model
 * that offers no effort setting reports an empty list for the life of the
 * session, so polling until the list appears would never stop.
 */
const MAX_RUNTIME_POLLS = 12;

/**
 * The reasoning effort a native (OpenHands-agent) conversation currently runs
 * at, and the levels its model offers. Local backends report both on the
 * conversation itself (adapter fields `reasoning_*`); cloud conversations
 * carry no list, so the values are read from the conversation's runtime
 * sandbox while it is RUNNING — the same direct-host path as the ACP session
 * read-back. A switch invalidates this key, so the bounded poll only covers
 * the wait for the session to first report its levels.
 */
export function useReasoningSessionEffort(
  conversation: AppConversation | null | undefined,
): { efforts: ACPEffortChoice[]; currentEffort: string | null } {
  const { backend } = useActiveBackend();
  const id = conversation?.id;
  const conversationUrl = conversation?.conversation_url;
  const sessionApiKey = conversation?.session_api_key;
  const isCloud = backend.kind === "cloud";
  const enabled =
    isCloud &&
    !!id &&
    !!conversationUrl &&
    !!sessionApiKey &&
    conversation?.sandbox_status === "RUNNING";

  const pollsRef = useRef(0);
  useEffect(() => {
    pollsRef.current = 0;
  }, [id, conversationUrl]);

  const runtime = useQuery({
    queryKey: [
      REASONING_SESSION_RUNTIME_QUERY_KEY,
      id,
      conversationUrl,
      sessionApiKey,
    ],
    queryFn: () =>
      AgentServerConversationService.getRuntimeConversation(
        id as string,
        conversationUrl,
        sessionApiKey,
      ),
    enabled,
    refetchInterval: (query) => {
      if (query.state.data?.available_efforts?.length) return false;
      pollsRef.current += 1;
      return pollsRef.current <= MAX_RUNTIME_POLLS ? 10_000 : false;
    },
    staleTime: Infinity,
    retry: false,
  });

  if (isCloud) {
    return {
      efforts: runtime.data?.available_efforts ?? NO_EFFORTS,
      currentEffort: runtime.data?.current_effort ?? null,
    };
  }
  return {
    efforts: conversation?.reasoning_available_efforts ?? NO_EFFORTS,
    currentEffort: conversation?.reasoning_current_effort ?? null,
  };
}
