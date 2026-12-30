import { getActiveBackend } from "#/api/backend-registry/active-store";
import { assertActiveEnvironment } from "#/utils/assert-active-environment";
import type { TFunction } from "i18next";
import {
  resolveConversationRuntime,
  uploadFilesToConversation,
} from "#/api/conversation-file-upload.api";
import AgentServerConversationService from "#/api/conversation-service/agent-server-conversation-service.api";
import type { SendMessageRequest } from "#/api/conversation-service/agent-server-conversation-service.types";
import { convertImageToBase64 } from "#/utils/convert-image-to-base-64";
import { displayErrorToast } from "#/utils/custom-toast-handlers";
import {
  MAX_EMBEDDED_IMAGE_DATA_URL_LENGTH,
  partitionImagesForUpload,
} from "#/components/features/chat/utils/chat-input.utils";
import { validateFiles } from "#/utils/file-validation";
import { I18nKey } from "#/i18n/declaration";

export interface SendMessageWithAttachmentsResult {
  text: string;
  content: string;
  imageUrls: string[];
  fileUrls: string[];
  timestamp: string;
}

export async function sendMessageWithAttachments(options: {
  conversationId: string;
  content: string;
  images: File[];
  files: File[];
  imagesMarkedUploadAsFile: string[];
  t: TFunction;
  requireAllAttachments?: boolean;
}): Promise<SendMessageWithAttachmentsResult> {
  const environment = getActiveBackend();
  const {
    conversationId,
    content,
    images,
    files,
    imagesMarkedUploadAsFile,
    t,
  } = options;

  const { imagesToEmbed, imagesAsFiles } = partitionImagesForUpload(
    images,
    imagesMarkedUploadAsFile,
  );
  const filesToUpload = [...files, ...imagesAsFiles];

  const validation = validateFiles([...imagesToEmbed, ...filesToUpload]);
  if (!validation.isValid) {
    throw new Error(validation.errorMessage ?? "Invalid attachments");
  }

  // An image that fails conversion (unreadable format) falls back to a
  // workspace upload instead of failing the whole send.
  const embedResults = await Promise.allSettled(
    imagesToEmbed.map((image) => convertImageToBase64(image)),
  );
  const imageUrls = embedResults.flatMap((result) =>
    result.status === "fulfilled" &&
    result.value.length <= MAX_EMBEDDED_IMAGE_DATA_URL_LENGTH
      ? [result.value]
      : [],
  );
  embedResults.forEach((result, index) => {
    if (
      result.status === "rejected" ||
      (result.status === "fulfilled" &&
        result.value.length > MAX_EMBEDDED_IMAGE_DATA_URL_LENGTH)
    ) {
      filesToUpload.push(imagesToEmbed[index]);
    }
  });

  assertActiveEnvironment(environment);
  const runtime = await resolveConversationRuntime(conversationId);
  assertActiveEnvironment(environment);

  const { skipped_files: skippedFiles, uploaded_files: uploadedFiles } =
    filesToUpload.length > 0
      ? await uploadFilesToConversation(
          conversationId,
          filesToUpload,
          undefined,
          runtime,
        )
      : { skipped_files: [], uploaded_files: [] };

  if (options.requireAllAttachments && skippedFiles.length > 0) {
    throw new Error(skippedFiles.map((file) => file.reason).join("\n"));
  }
  skippedFiles.forEach((file) => displayErrorToast(file.reason));

  const filePrompt = `${t(I18nKey.CHAT_INTERFACE$AUGMENTED_PROMPT_FILES_TITLE)}: ${uploadedFiles.join("\n\n")}`;
  const prompt =
    uploadedFiles.length > 0 ? `${content}\n\n${filePrompt}` : content;

  const timestamp = new Date().toISOString();

  // Omit the text part for an image-only message: an empty text part is
  // at best wasted payload and at worst rejected by the runtime.
  const messageContent: SendMessageRequest = {
    role: "user",
    content: prompt ? [{ type: "text", text: prompt }] : [],
  };

  if (imageUrls.length > 0) {
    messageContent.content.push({
      type: "image",
      image_urls: imageUrls,
    });
  }

  assertActiveEnvironment(environment);
  try {
    await AgentServerConversationService.sendMessage(
      conversationId,
      messageContent,
      runtime,
    );
  } catch (sendError) {
    // Embedded images can still fail delivery (oversized body for the
    // runtime, or a slow link timing out the HTTP post). Retry once with
    // the images uploaded as workspace files and referenced by name in
    // the prompt, mirroring the in-conversation send path; if the upload
    // also fails, surface the original send error.
    if (imageUrls.length === 0 || imagesToEmbed.length === 0) {
      throw sendError;
    }
    const fallbackUpload = await uploadFilesToConversation(
      conversationId,
      imagesToEmbed,
      undefined,
      runtime,
    );
    fallbackUpload.skipped_files.forEach((file) =>
      displayErrorToast(file.reason),
    );
    if (fallbackUpload.uploaded_files.length === 0) {
      throw sendError;
    }
    const fallbackFilePrompt = `${t(I18nKey.CHAT_INTERFACE$AUGMENTED_PROMPT_FILES_TITLE)}: ${fallbackUpload.uploaded_files.join("\n\n")}`;
    const fallbackPrompt =
      prompt.length > 0
        ? `${prompt}\n\n${fallbackFilePrompt}`
        : fallbackFilePrompt;
    assertActiveEnvironment(environment);
    await AgentServerConversationService.sendMessage(
      conversationId,
      {
        role: "user",
        content: [{ type: "text", text: fallbackPrompt }],
      },
      runtime,
    );
    return {
      text: content,
      content: fallbackPrompt,
      imageUrls,
      fileUrls: [...uploadedFiles, ...fallbackUpload.uploaded_files],
      timestamp,
    };
  }

  return {
    text: content,
    content: prompt,
    imageUrls,
    fileUrls: uploadedFiles,
    timestamp,
  };
}
