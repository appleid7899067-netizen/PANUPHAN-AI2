import { useCallback } from "react";

export type ChatAttachmentUploadOptions = {
  fromPaste?: boolean;
};
import { isFileImage } from "#/utils/is-file-image";
import { displayErrorToast } from "#/utils/custom-toast-handlers";
import { validateFiles } from "#/utils/file-validation";
import { processFiles, processImages } from "#/utils/file-processing";
import { useConversationStore } from "#/stores/conversation-store";
import { normalizeImageAttachments } from "#/utils/normalize-image-attachments";

/**
 * Shared attachment pipeline for home and conversation chat inputs.
 */
export function useChatAttachmentUpload() {
  const {
    images,
    files,
    addImages,
    addFiles,
    addFileLoading,
    removeFileLoading,
    addImageLoading,
    removeImageLoading,
    markImagesAsPasted,
    markImagesAsUploadAsFile,
  } = useConversationStore();

  const handleUpload = useCallback(
    async (selectedFiles: File[], _options?: ChatAttachmentUploadOptions) => {
      const validFiles = selectedFiles.filter((f) => !isFileImage(f));
      const rawImages = selectedFiles.filter((f) => isFileImage(f));

      // Shrink/convert oversized photos before validating, so real camera
      // photos are not rejected by the size limit meant for raw embeds.
      // Images the browser cannot decode are marked upload-as-file.
      const { files: validImages, uploadAsFileNames } =
        await normalizeImageAttachments(rawImages);

      const validation = validateFiles(
        [...validFiles, ...validImages],
        [...images, ...files],
      );

      if (!validation.isValid) {
        displayErrorToast(`Error: ${validation.errorMessage}`);
        return;
      }

      if (validImages.length > 0) {
        markImagesAsPasted(validImages.map((image) => image.name));
      }
      if (uploadAsFileNames.length > 0) {
        markImagesAsUploadAsFile(uploadAsFileNames);
      }

      validFiles.forEach((file) => addFileLoading(file.name));
      validImages.forEach((image) => addImageLoading(image.name));

      try {
        const [fileResults, imageResults] = await Promise.all([
          processFiles(validFiles),
          processImages(validImages),
        ]);

        if (fileResults.successful.length > 0) {
          addFiles(fileResults.successful);
          fileResults.successful.forEach((file) =>
            removeFileLoading(file.name),
          );
        }

        if (imageResults.successful.length > 0) {
          addImages(imageResults.successful);
          imageResults.successful.forEach((image) =>
            removeImageLoading(image.name),
          );
        }

        fileResults.failed.forEach(({ file, error }) => {
          removeFileLoading(file.name);
          displayErrorToast(
            `Failed to process file ${file.name}: ${error.message}`,
          );
        });

        imageResults.failed.forEach(({ file, error }) => {
          removeImageLoading(file.name);
          displayErrorToast(
            `Failed to process image ${file.name}: ${error.message}`,
          );
        });
      } catch {
        validFiles.forEach((file) => removeFileLoading(file.name));
        validImages.forEach((image) => removeImageLoading(image.name));
        displayErrorToast(
          "An unexpected error occurred while processing files",
        );
      }
    },
    [
      images,
      files,
      addImages,
      addFiles,
      addFileLoading,
      removeFileLoading,
      addImageLoading,
      removeImageLoading,
      markImagesAsPasted,
      markImagesAsUploadAsFile,
    ],
  );

  return { handleUpload };
}
