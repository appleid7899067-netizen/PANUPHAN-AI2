import * as activeStore from "#/api/backend-registry/active-store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendMessageWithAttachments } from "#/utils/send-message-with-attachments";

const mocks = vi.hoisted(() => ({
  partition: vi.fn(),
  validate: vi.fn(),
  convert: vi.fn(),
  resolveRuntime: vi.fn(),
  upload: vi.fn(),
  sendMessage: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("#/components/features/chat/utils/chat-input.utils", () => ({
  partitionImagesForUpload: mocks.partition,
  MAX_EMBEDDED_IMAGE_DATA_URL_LENGTH: 256_000,
}));

vi.mock("#/utils/file-validation", () => ({
  validateFiles: mocks.validate,
}));

vi.mock("#/utils/convert-image-to-base-64", () => ({
  convertImageToBase64: mocks.convert,
}));

vi.mock("#/api/conversation-file-upload.api", () => ({
  resolveConversationRuntime: mocks.resolveRuntime,
  uploadFilesToConversation: mocks.upload,
}));

vi.mock(
  "#/api/conversation-service/agent-server-conversation-service.api",
  () => ({
    default: { sendMessage: mocks.sendMessage },
  }),
);

vi.mock("#/utils/custom-toast-handlers", () => ({
  displayErrorToast: mocks.toast,
}));

const translate = vi.fn((key: string) => `translated:${key}`);
const image = new File(["image"], "image.png", { type: "image/png" });
const imageFile = new File(["large image"], "large.png", {
  type: "image/png",
});
const documentFile = new File(["notes"], "notes.txt", {
  type: "text/plain",
});

function options() {
  return {
    conversationId: "conversation-1",
    content: "Please inspect these files",
    images: [image, imageFile],
    files: [documentFile],
    imagesMarkedUploadAsFile: ["large.png"],
    t: translate as never,
  };
}

describe("sendMessageWithAttachments", () => {
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.partition.mockReturnValue({
      imagesToEmbed: [image],
      imagesAsFiles: [imageFile],
    });
    mocks.validate.mockReturnValue({ isValid: true });
    mocks.convert.mockResolvedValue("data:image/png;base64,aW1hZ2U=");
    mocks.resolveRuntime.mockResolvedValue({ kind: "remote" });
    mocks.upload.mockResolvedValue({
      skipped_files: [{ reason: "large.png was skipped" }],
      uploaded_files: ["/workspace/notes.txt", "/workspace/large.png"],
    });
    mocks.sendMessage.mockResolvedValue(undefined);
  });

  it("uploads files, embeds images, reports skips, and sends the augmented prompt", async () => {
    const result = await sendMessageWithAttachments(options());

    expect(mocks.partition).toHaveBeenCalledWith(
      [image, imageFile],
      ["large.png"],
    );
    expect(mocks.validate).toHaveBeenCalledWith([
      image,
      documentFile,
      imageFile,
    ]);
    expect(mocks.upload).toHaveBeenCalledWith(
      "conversation-1",
      [documentFile, imageFile],
      undefined,
      { kind: "remote" },
    );
    expect(mocks.toast).toHaveBeenCalledWith("large.png was skipped");
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      "conversation-1",
      {
        role: "user",
        content: [
          {
            type: "text",
            text: "Please inspect these files\n\ntranslated:CHAT_INTERFACE$AUGMENTED_PROMPT_FILES_TITLE: /workspace/notes.txt\n\n/workspace/large.png",
          },
          {
            type: "image",
            image_urls: ["data:image/png;base64,aW1hZ2U="],
          },
        ],
      },
      { kind: "remote" },
    );
    expect(result).toMatchObject({
      text: "Please inspect these files",
      content:
        "Please inspect these files\n\ntranslated:CHAT_INTERFACE$AUGMENTED_PROMPT_FILES_TITLE: /workspace/notes.txt\n\n/workspace/large.png",
      imageUrls: ["data:image/png;base64,aW1hZ2U="],
      fileUrls: ["/workspace/notes.txt", "/workspace/large.png"],
    });
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it("preserves a startup request instead of sending it with missing attachments", async () => {
    await expect(
      sendMessageWithAttachments({ ...options(), requireAllAttachments: true }),
    ).rejects.toThrow("large.png was skipped");
    expect(mocks.sendMessage).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("does not send the prompt after changing organization during upload", async () => {
    const original = activeStore.getActiveBackend();
    const active = vi
      .spyOn(activeStore, "getActiveBackend")
      .mockReturnValue(original);
    mocks.upload.mockImplementationOnce(async () => {
      active.mockReturnValue({ ...original, orgId: "other" });
      return { skipped_files: [], uploaded_files: ["notes.txt"] };
    });
    await expect(sendMessageWithAttachments(options())).rejects.toThrow(
      "CONVERSATION$START_ENVIRONMENT_CHANGED",
    );
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it("sends plain text without calling the upload or image converters", async () => {
    mocks.partition.mockReturnValue({ imagesToEmbed: [], imagesAsFiles: [] });
    const plain = options();
    plain.images = [];
    plain.files = [];
    plain.imagesMarkedUploadAsFile = [];

    const result = await sendMessageWithAttachments(plain);

    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.convert).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.sendMessage.mock.calls[0][1]).toEqual({
      role: "user",
      content: [{ type: "text", text: plain.content }],
    });
    expect(result.content).toBe(plain.content);
  });

  it("throws the validator's attachment error before resolving a runtime", async () => {
    mocks.validate.mockReturnValue({
      isValid: false,
      errorMessage: "Attachment is too large",
    });
    await expect(sendMessageWithAttachments(options())).rejects.toThrow(
      "Attachment is too large",
    );
    expect(mocks.resolveRuntime).not.toHaveBeenCalled();
  });

  it("uses a fallback error for invalid attachments without a message", async () => {
    mocks.validate.mockReturnValue({ isValid: false });
    await expect(sendMessageWithAttachments(options())).rejects.toThrow(
      "Invalid attachments",
    );
  });

  it("falls back to uploading an image whose conversion fails", async () => {
    mocks.convert.mockRejectedValue(new Error("cannot decode"));

    const result = await sendMessageWithAttachments(options());

    expect(mocks.upload).toHaveBeenCalledWith(
      "conversation-1",
      [documentFile, imageFile, image],
      undefined,
      { kind: "remote" },
    );
    expect(result.imageUrls).toEqual([]);
    expect(mocks.sendMessage.mock.calls[0][1].content).toEqual([
      expect.objectContaining({
        text: expect.stringContaining("/workspace/large.png"),
      }),
    ]);
  });

  it("omits the text part for an image-only message", async () => {
    const plain = options();
    plain.content = "";
    plain.files = [];
    plain.imagesMarkedUploadAsFile = [];
    mocks.partition.mockReturnValue({
      imagesToEmbed: [image],
      imagesAsFiles: [],
    });
    mocks.upload.mockResolvedValue({ skipped_files: [], uploaded_files: [] });

    const result = await sendMessageWithAttachments(plain);

    expect(mocks.sendMessage.mock.calls[0][1].content).toEqual([
      { type: "image", image_urls: ["data:image/png;base64,aW1hZ2U="] },
    ]);
    expect(result.content).toBe("");
  });

  it("uploads an image whose embedded data URL is too large", async () => {
    mocks.convert.mockResolvedValue(
      `data:image/png;base64,${"x".repeat(256_001)}`,
    );

    const result = await sendMessageWithAttachments(options());

    expect(mocks.upload).toHaveBeenCalledWith(
      "conversation-1",
      [documentFile, imageFile, image],
      undefined,
      { kind: "remote" },
    );
    expect(result.imageUrls).toEqual([]);
  });

  it("retries as a workspace upload when the embedded send fails", async () => {
    mocks.sendMessage
      .mockRejectedValueOnce(new Error("Request failed with status code 413"))
      .mockResolvedValue(undefined);
    mocks.upload
      .mockResolvedValueOnce({
        skipped_files: [],
        uploaded_files: ["/workspace/notes.txt", "/workspace/large.png"],
      })
      .mockResolvedValueOnce({
        skipped_files: [],
        uploaded_files: ["image.png"],
      });

    const result = await sendMessageWithAttachments(options());

    expect(mocks.upload).toHaveBeenCalledWith(
      "conversation-1",
      [image],
      undefined,
      { kind: "remote" },
    );
    expect(mocks.sendMessage).toHaveBeenCalledTimes(2);
    expect(mocks.sendMessage.mock.calls[1][1].content).toEqual([
      {
        type: "text",
        text: "Please inspect these files\n\ntranslated:CHAT_INTERFACE$AUGMENTED_PROMPT_FILES_TITLE: /workspace/notes.txt\n\n/workspace/large.png\n\ntranslated:CHAT_INTERFACE$AUGMENTED_PROMPT_FILES_TITLE: image.png",
      },
    ]);
    expect(result.content).toContain("image.png");
    expect(result.fileUrls).toEqual([
      "/workspace/notes.txt",
      "/workspace/large.png",
      "image.png",
    ]);
  });
});
