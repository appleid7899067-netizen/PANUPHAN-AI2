import { getActiveBackend } from "../backend-registry/active-store";
import { batchGetCloudConversations } from "./conversation-service.api";

export interface CloudConversationRuntimeContext {
  conversationUrl: string | null;
  sessionApiKey: string | null;
}

const RUNTIME_POLL_INITIAL_DELAY_MS = 500;
const RUNTIME_POLL_MAX_DELAY_MS = 3000;

/**
 * Resolve a cloud conversation's runtime URL + session key, polling the
 * App API until both are published (or `timeoutMs` elapses; 0 = one shot).
 *
 * A start task can read READY moments before the app-conversation row
 * carries its runtime coordinates, so one-shot resolution turned that
 * lag into a permanent send/delivery failure. Polling here makes the
 * first message survive the race. Bails out immediately if the active
 * backend/org changes underfoot, returning nulls.
 */
export async function waitForCloudConversationRuntime(
  conversationId: string,
  timeoutMs = 30_000,
): Promise<CloudConversationRuntimeContext> {
  const started = getActiveBackend();
  const deadline = Date.now() + timeoutMs;
  let delay = RUNTIME_POLL_INITIAL_DELAY_MS;

  for (;;) {
    try {
      const [conversation] = await batchGetCloudConversations([conversationId]);
      const conversationUrl = conversation?.conversation_url?.trim() || null;
      const sessionApiKey = conversation?.session_api_key?.trim() || null;
      if (conversationUrl && sessionApiKey) {
        return { conversationUrl, sessionApiKey };
      }
      if (Date.now() >= deadline) {
        return { conversationUrl, sessionApiKey };
      }
    } catch (error) {
      if (Date.now() >= deadline) {
        throw error;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(delay * 2, RUNTIME_POLL_MAX_DELAY_MS);

    const current = getActiveBackend();
    if (
      current.backend.id !== started.backend.id ||
      current.backend.host !== started.backend.host ||
      current.backend.connectionRevision !==
        started.backend.connectionRevision ||
      current.orgId !== started.orgId
    ) {
      return { conversationUrl: null, sessionApiKey: null };
    }
  }
}
