import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SendMessageRequest } from "#/api/conversation-service/agent-server-conversation-service.types";
import { sendMessageWithAttachments } from "./send-message-with-attachments";

const mocks = vi.hoisted(() => ({
  uploadFilesToConversation: vi.fn(),
  sendMessage: vi.fn(),
}));

vi.mock("#/api/backend-registry/active-store", () => ({
  getActiveBackend: () => ({ backend: { kind: "local" } }),
}));

vi.mock("#/utils/assert-active-environment", () => ({
  assertActiveEnvironment: vi.fn(),
}));

vi.mock("#/api/conversation-file-upload.api", () => ({
  resolveConversationRuntime: vi.fn(async () => ({
    conversationUrl: null,
    sessionApiKey: null,
  })),
  uploadFilesToConversation: mocks.uploadFilesToConversation,
}));

vi.mock(
  "#/api/conversation-service/agent-server-conversation-service.api",
  () => ({
    default: { sendMessage: mocks.sendMessage },
  }),
);

vi.mock("#/utils/convert-image-to-base-64", () => ({
  convertImageToBase64: vi.fn(async () => "data:image/png;base64,abc"),
}));

vi.mock("#/utils/custom-toast-handlers", () => ({
  displayErrorToast: vi.fn(),
}));

const t = ((key: string) => key) as never;

function imageFile(name = "shot.png"): File {
  return new File(["x"], name, { type: "image/png" });
}

function sentMessage(): SendMessageRequest {
  return mocks.sendMessage.mock.calls[0][1] as SendMessageRequest;
}

describe("sendMessageWithAttachments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendMessage.mockResolvedValue(undefined);
    mocks.uploadFilesToConversation.mockResolvedValue({
      uploaded_files: ["shot.png"],
      skipped_files: [],
    });
  });

  it("saves embedded images as workspace files and names them in the prompt", async () => {
    const result = await sendMessageWithAttachments({
      conversationId: "conv-1",
      content: "what is this?",
      images: [imageFile()],
      files: [],
      imagesMarkedUploadAsFile: [],
      t,
    });

    // The image is both embedded (vision models) and saved as a file.
    expect(mocks.uploadFilesToConversation).toHaveBeenCalledWith("conv-1", [
      expect.objectContaining({ name: "shot.png" }),
    ]);
    const message = sentMessage();
    expect(message.content).toContainEqual({
      type: "image",
      image_urls: ["data:image/png;base64,abc"],
    });
    expect(message.content[0]).toEqual({
      type: "text",
      text: expect.stringContaining("shot.png"),
    });
    expect(result.imageUrls).toEqual(["data:image/png;base64,abc"]);
    // The prompt copy is not reported as a user-picked file attachment.
    expect(result.fileUrls).toEqual([]);
  });

  it("still sends the embedded image when saving the file copy fails", async () => {
    mocks.uploadFilesToConversation.mockRejectedValue(
      new Error("Conversation sandbox is still starting"),
    );

    const result = await sendMessageWithAttachments({
      conversationId: "conv-1",
      content: "what is this?",
      images: [imageFile()],
      files: [],
      imagesMarkedUploadAsFile: [],
      t,
    });

    const message = sentMessage();
    expect(message.content).toEqual([
      { type: "text", text: "what is this?" },
      { type: "image", image_urls: ["data:image/png;base64,abc"] },
    ]);
    expect(result.imageUrls).toEqual(["data:image/png;base64,abc"]);
  });

  it("does not upload copies when there are no embedded images", async () => {
    await sendMessageWithAttachments({
      conversationId: "conv-1",
      content: "hello",
      images: [],
      files: [],
      imagesMarkedUploadAsFile: [],
      t,
    });

    expect(mocks.uploadFilesToConversation).not.toHaveBeenCalled();
    expect(sentMessage().content).toEqual([{ type: "text", text: "hello" }]);
  });

  it("keeps explicit file attachments required when asked", async () => {
    mocks.uploadFilesToConversation.mockResolvedValue({
      uploaded_files: [],
      skipped_files: [{ name: "notes.txt", reason: "too big" }],
    });

    await expect(
      sendMessageWithAttachments({
        conversationId: "conv-1",
        content: "see attached",
        images: [],
        files: [new File(["x"], "notes.txt", { type: "text/plain" })],
        imagesMarkedUploadAsFile: [],
        t,
        requireAllAttachments: true,
      }),
    ).rejects.toThrow("too big");
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });
});
