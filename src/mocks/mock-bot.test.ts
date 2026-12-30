import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildMockBotReply,
  chunkMockText,
  extractMockMessageContent,
  extractMockUserContent,
  handleMockUserMessage,
  readMockBotEvents,
  restoreMockBotEvents,
} from "./mock-bot";
import { useEventStore } from "#/stores/use-event-store";
import { useOptimisticUserMessageStore } from "#/stores/optimistic-user-message-store";
import type { MessageEvent } from "#/types/agent-server/core";

const CONVERSATION_ID = "conv-1";

function streamedText(): string {
  for (const event of useEventStore.getState().uiEvents) {
    if (event.id?.startsWith("mock-bot-")) {
      // A live slot carries accumulated text in `content`; the durable
      // MessageEvent that retires it carries `llm_message.content` instead.
      const slot = event as unknown as { content?: string | null };
      if (typeof slot.content === "string") {
        return slot.content;
      }
      const message = event as unknown as MessageEvent;
      const content = message.llm_message?.content as
        Array<{ type?: string; text?: string }> | undefined;
      return content?.[0]?.text ?? "";
    }
  }
  return "";
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  useEventStore.getState().clearEventsForConversation(CONVERSATION_ID);
  useOptimisticUserMessageStore.setState({
    pendingMessages: [],
    confirmedEventIds: new Set(),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("extractMockUserContent", () => {
  it("joins text parts and detects images", () => {
    expect(
      extractMockUserContent([
        { type: "text", text: "hello " },
        { type: "text", text: "bot" },
        { type: "image", image_urls: ["data:image/png;base64,xx"] },
      ]),
    ).toMatchObject({ text: "hello bot", hasImage: true });
  });

  it("accepts a plain string", () => {
    expect(extractMockUserContent("hi")).toMatchObject({
      text: "hi",
      hasImage: false,
    });
  });

  it("returns empty for content-less payloads", () => {
    expect(extractMockUserContent(undefined)).toMatchObject({
      text: "",
      hasImage: false,
    });
    expect(extractMockUserContent([{ type: "image" }])).toMatchObject({
      text: "",
      hasImage: true,
    });
  });
});

describe("extractMockMessageContent", () => {
  it("reads the SDK { role, content } shape", () => {
    const content = [{ type: "text", text: "a" }];
    expect(extractMockMessageContent({ role: "user", content })).toBe(content);
  });

  it("reads the legacy { action, args.content } shape", () => {
    const content = [{ type: "text", text: "b" }];
    expect(
      extractMockMessageContent({ action: "message", args: { content } }),
    ).toBe(content);
  });
});

describe("reply + chunking", () => {
  it("quotes the user text in the reply", () => {
    expect(buildMockBotReply("สวัสดี", false)).toContain("“สวัสดี”");
  });

  it("chunks by code points without losing characters", () => {
    const text = "สวัสดีครับ hello";
    expect(chunkMockText(text, 3).join("")).toBe(text);
    expect(chunkMockText("")).toEqual([]);
  });
});

describe("handleMockUserMessage", () => {
  it("confirms the optimistic bubble and streams a durable reply", () => {
    useOptimisticUserMessageStore
      .getState()
      .enqueuePendingMessage({ conversationId: CONVERSATION_ID, text: "ping" });
    expect(
      useOptimisticUserMessageStore.getState().pendingMessages,
    ).toHaveLength(1);

    const handled = handleMockUserMessage(CONVERSATION_ID, [
      { type: "text", text: "ping" },
    ]);
    expect(handled).toBe(true);

    // The durable user event consumes the optimistic bubble immediately.
    expect(
      useOptimisticUserMessageStore.getState().pendingMessages,
    ).toHaveLength(0);
    const afterSend = useEventStore.getState().uiEvents;
    expect(afterSend.some((e) => e.id?.startsWith("mock-user-"))).toBe(true);
    // Streaming slot opened with the bot's item id.
    expect(afterSend.some((e) => e.id?.startsWith("mock-bot-"))).toBe(true);
    expect(streamedText()).toBe("");

    // Partial stream mid-flight.
    vi.advanceTimersByTime(350 + 40 * 5);
    expect(streamedText().length).toBeGreaterThan(0);

    // Run to completion: slot is replaced by the durable agent message.
    vi.runAllTimers();
    const finalText = streamedText();
    expect(finalText).toContain("ping");
    const durable = useEventStore
      .getState()
      .events.find((e) => e.id?.startsWith("mock-bot-"));
    expect(durable).toBeDefined();

    // Both events persisted for reload restore.
    expect(readMockBotEvents(CONVERSATION_ID)).toHaveLength(2);
  });

  it("streams an image acknowledgement for image-only messages", () => {
    expect(
      handleMockUserMessage(CONVERSATION_ID, [
        { type: "image", image_urls: ["data:image/jpeg;base64,xx"] },
      ]),
    ).toBe(true);
    vi.runAllTimers();
    expect(streamedText()).toContain("รูปภาพ");
  });

  it("ignores payloads without text or image", () => {
    expect(handleMockUserMessage(CONVERSATION_ID, [])).toBe(false);
    expect(handleMockUserMessage(CONVERSATION_ID, undefined)).toBe(false);
  });

  it("does not append to a different conversation loaded meanwhile", () => {
    expect(
      handleMockUserMessage(CONVERSATION_ID, [{ type: "text", text: "hey" }]),
    ).toBe(true);
    useEventStore.getState().clearEventsForConversation("other");
    vi.runAllTimers();
    expect(
      useEventStore.getState().events.some((e) => e.id?.startsWith("mock-")),
    ).toBe(false);
    // …but the events were persisted, so returning restores them.
    useEventStore.getState().clearEventsForConversation(CONVERSATION_ID);
    restoreMockBotEvents(CONVERSATION_ID);
    expect(
      useEventStore
        .getState()
        .events.some((e) => e.id?.startsWith("mock-bot-")),
    ).toBe(true);
  });
});
