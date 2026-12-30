/**
 * Mock Bot — a fake streaming agent for Mock API (preview) mode.
 *
 * In mock mode there is no agent server and no WebSocket: mock fixtures have
 * `conversation_url: null`, so nothing can stream a reply back and the user
 * only ever sees their own (optimistic) bubble. This module closes that gap
 * for previews by watching the intercepted `POST /api/conversations/:id/events`
 * requests (MSW `request:start`) and driving the *real* event-store streaming
 * API (`openStreamingSlot` → `appendStreamingDeltas` → durable `addEvent`),
 * i.e. the exact rendering path a live `/sockets/session/{id}` stream uses.
 *
 * Reply events are persisted to localStorage so a page reload keeps the
 * conversation history; `restoreMockBotEvents` re-seeds the store on return.
 * Installed only when the mock worker runs (see entry.client.tsx) — never in
 * production builds against a real backend.
 */
import type { SetupWorker } from "msw/browser";
import type { MessageEvent, OpenHandsEvent } from "#/types/agent-server/core";
import { useEventStore } from "#/stores/use-event-store";
import { useOptimisticUserMessageStore } from "#/stores/optimistic-user-message-store";

const STORAGE_KEY = "panuphan-mock-bot-events-v1";
const STREAM_DELAY_MS = 350;
const STREAM_CHUNK_MS = 40;
const STREAM_CHUNK_CHARS = 3;

let replySequence = 0;
let installed = false;

type ContentPart = { type?: string; text?: unknown; [key: string]: unknown };

/** Extract visible text and image presence from a message `content` payload. */
export function extractMockUserContent(content: unknown): {
  text: string;
  hasImage: boolean;
  parts: ContentPart[];
} {
  if (typeof content === "string") {
    return {
      text: content,
      hasImage: false,
      parts: content ? [{ type: "text", text: content }] : [],
    };
  }
  if (!Array.isArray(content)) {
    return { text: "", hasImage: false, parts: [] };
  }
  const parts = content.filter(
    (part): part is ContentPart => typeof part === "object" && part !== null,
  );
  const text = parts
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text as string)
    .join("");
  const hasImage = parts.some((part) => part.type === "image");
  return { text, hasImage, parts };
}

/**
 * Pull the user-message content out of a POST /events body. Two shapes reach
 * the mock: the SDK's `{ role: "user", content: [...] }` and the legacy
 * action envelope `{ action: "message", args: { content: [...] } }`.
 */
export function extractMockMessageContent(body: unknown): unknown {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const record = body as Record<string, unknown>;
  if ("content" in record) {
    return record.content;
  }
  const args = record.args as Record<string, unknown> | undefined;
  return args?.content;
}

/** The canned reply streamed back for a user message. */
export function buildMockBotReply(text: string, hasImage: boolean): string {
  const received = text
    ? `ได้รับข้อความของคุณแล้ว: “${text}”`
    : hasImage
      ? "ได้รับรูปภาพของคุณแล้วครับ 📷"
      : "ได้รับข้อความของคุณแล้วครับ";
  return [
    `สวัสดีครับ! ${received}`,
    "",
    "นี่คือข้อความตอบกลับจำลองแบบสตรีมมิ่งจาก Mock Bot ในโหมด Preview ครับ — ในการใช้งานจริง ข้อความของบอทจะสตรีมมาจาก agent server ผ่าน WebSocket",
    "ลองพิมพ์ข้อความหรือส่งรูปภาพอีกครั้งได้เลย ผมจะตอบแบบสตรีมมิ่งให้ทุกครั้งครับ",
  ].join("\n");
}

/** Split text into small chunks so the reply visibly streams token by token. */
export function chunkMockText(
  text: string,
  size = STREAM_CHUNK_CHARS,
): string[] {
  const chars = Array.from(text);
  const chunks: string[] = [];
  for (let i = 0; i < chars.length; i += size) {
    chunks.push(chars.slice(i, i + size).join(""));
  }
  return chunks;
}

function readPersistedEvents(): Record<string, OpenHandsEvent[]> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OpenHandsEvent[]>;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

/** Returned bot history for a conversation (survives reloads). */
export function readMockBotEvents(conversationId: string): OpenHandsEvent[] {
  return readPersistedEvents()[conversationId] ?? [];
}

function persistMockBotEvents(
  conversationId: string,
  events: OpenHandsEvent[],
): void {
  try {
    const all = readPersistedEvents();
    const existing = all[conversationId] ?? [];
    const seen = new Set(
      existing.map((event) => (event as { id?: string }).id),
    );
    const merged = [
      ...existing,
      ...events.filter((event) => !seen.has(event.id)),
    ];
    all[conversationId] = merged;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage unavailable/full — streaming still works for this session.
  }
}

function buildMessageEvent(
  id: string,
  role: "user" | "agent",
  content: unknown,
): MessageEvent {
  return {
    id,
    timestamp: new Date().toISOString(),
    source: role === "user" ? "user" : "agent",
    llm_message: {
      role: role === "user" ? "user" : "assistant",
      content: content as MessageEvent["llm_message"]["content"],
    },
    activated_skills: [],
    extended_content: [],
  };
}

const isConversationLoaded = (conversationId: string) =>
  useEventStore.getState().loadedConversationId === conversationId;

/**
 * Handle one intercepted user message: confirm the optimistic bubble with a
 * durable user event, then stream the canned reply into the slot API.
 * Returns false when the payload carries neither text nor an image.
 */
export function handleMockUserMessage(
  conversationId: string,
  content: unknown,
): boolean {
  const { text, hasImage, parts } = extractMockUserContent(content);
  if (!text && !hasImage) {
    return false;
  }

  replySequence += 1;
  const userEvent = buildMessageEvent(
    `mock-user-${replySequence}`,
    "user",
    parts,
  );
  const agentId = `mock-bot-${replySequence}`;
  const replyText = buildMockBotReply(text, hasImage);
  const agentEvent = buildMessageEvent(agentId, "agent", [
    { type: "text", text: replyText },
  ]);

  // Persist both events up front: if the user navigates away mid-stream (or
  // reloads), the history is restored from localStorage on return.
  persistMockBotEvents(conversationId, [userEvent, agentEvent]);

  if (!isConversationLoaded(conversationId)) {
    return true;
  }

  useOptimisticUserMessageStore
    .getState()
    .consumeMatchingPendingMessage(conversationId, text, userEvent);
  const store = useEventStore.getState();
  store.addEvent(userEvent);
  store.openStreamingSlot({ type: "item_started", item_id: agentId });

  const chunks = chunkMockText(replyText);
  let index = 0;
  const finish = () => {
    const finishStore = useEventStore.getState();
    if (isConversationLoaded(conversationId)) {
      // The durable event retires the streaming slot (same id).
      finishStore.addEvent(agentEvent);
      finishStore.abortStreamingSlot(agentId);
    }
  };
  const tick = () => {
    if (!isConversationLoaded(conversationId)) {
      return;
    }
    if (index >= chunks.length) {
      finish();
      return;
    }
    useEventStore.getState().appendStreamingDeltas([
      {
        type: "delta",
        item_id: agentId,
        order: index,
        kind: "text",
        content: chunks[index],
      },
    ]);
    index += 1;
    window.setTimeout(tick, STREAM_CHUNK_MS);
  };
  window.setTimeout(tick, STREAM_DELAY_MS);
  return true;
}

const restoredFor = new Set<string>();

/** Re-seed the event store from persisted bot history for the open chat. */
export function restoreMockBotEvents(conversationId: string): void {
  if (!isConversationLoaded(conversationId)) {
    return;
  }
  const events = readMockBotEvents(conversationId);
  if (events.length === 0) {
    return;
  }
  const key = `${conversationId}:${events.length}`;
  if (restoredFor.has(key)) {
    return;
  }
  restoredFor.add(key);
  useEventStore.getState().addEvents(events);
}

function conversationIdFromPath(pathname: string): string | null {
  const match = pathname.match(/\/conversations\/([^/]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/**
 * Wire the bot into the MSW worker: every intercepted message POST schedules
 * a streaming reply, and returning to a conversation restores its history.
 */
export function installMockBot(worker: SetupWorker): void {
  if (installed || typeof window === "undefined") {
    return;
  }
  installed = true;

  worker.events.on("request:start", ({ request }) => {
    if (request.method !== "POST") {
      return;
    }
    const match = request.url.match(
      /\/api\/conversations\/([^/]+)\/events(?:\?|$)/,
    );
    if (!match?.[1]) {
      return;
    }
    const conversationId = decodeURIComponent(match[1]);
    void request
      .clone()
      .text()
      .then((raw) => {
        if (!raw) return;
        try {
          handleMockUserMessage(
            conversationId,
            extractMockMessageContent(JSON.parse(raw) as unknown),
          );
        } catch {
          // Non-JSON body — not a chat message; ignore.
        }
      })
      .catch(() => undefined);
  });

  const maybeRestore = () => {
    const conversationId = conversationIdFromPath(window.location.pathname);
    if (conversationId) {
      restoreMockBotEvents(conversationId);
    }
  };
  // Store changes cover link-click navigation (the provider clears/seeds the
  // store on conversation switch); popstate covers back/forward.
  useEventStore.subscribe(maybeRestore);
  window.addEventListener("popstate", maybeRestore);
  maybeRestore();
}
