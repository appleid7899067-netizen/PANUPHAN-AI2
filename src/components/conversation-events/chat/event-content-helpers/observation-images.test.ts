import { describe, expect, it } from "vitest";
import type { ObservationEvent } from "#/types/agent-server/core";
import { getObservationImageUrls } from "./observation-images";

function eventWithContent(content: unknown): ObservationEvent {
  return {
    id: "observation-event",
    timestamp: "2026-01-02T03:04:05.000Z",
    source: "environment",
    tool_name: "tool-name",
    tool_call_id: "tool-call",
    action_id: "action-event",
    observation: { kind: "MCPToolObservation", content },
  } as unknown as ObservationEvent;
}

describe("getObservationImageUrls", () => {
  it("collects image urls from content parts in order", () => {
    const event = eventWithContent([
      { type: "text", text: "screenshot taken" },
      { type: "image", image_urls: ["data:image/png;base64,aaa"] },
      { type: "image", image_urls: ["data:image/png;base64,bbb", ""] },
    ]);

    expect(getObservationImageUrls(event)).toEqual([
      "data:image/png;base64,aaa",
      "data:image/png;base64,bbb",
    ]);
  });

  it("returns nothing for text-only or missing content", () => {
    expect(
      getObservationImageUrls(
        eventWithContent([{ type: "text", text: "hello" }]),
      ),
    ).toEqual([]);
    expect(getObservationImageUrls(eventWithContent("plain text"))).toEqual([]);
    expect(getObservationImageUrls(eventWithContent(undefined))).toEqual([]);
  });

  it("ignores malformed image parts", () => {
    const event = eventWithContent([
      { type: "image" },
      { type: "image", image_urls: "not-an-array" },
      { type: "image", image_urls: [42, null] },
      "nope",
      null,
    ]);

    expect(getObservationImageUrls(event)).toEqual([]);
  });
});
