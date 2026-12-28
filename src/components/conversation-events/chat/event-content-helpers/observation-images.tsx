import React from "react";
import { ObservationEvent } from "#/types/agent-server/core";
import { ImageCarousel } from "../../../features/images/image-carousel";
import { MarkdownRenderer } from "../../../features/markdown/markdown-renderer";
import { useActiveConversation } from "#/hooks/query/use-active-conversation";
import { useWorkspaceSession } from "#/hooks/query/use-workspace-session";
import { resolveWorkspaceImageSrc } from "#/utils/workspace-image-url";

/**
 * Image URLs carried by an observation's content parts, in order.
 *
 * Tool results can attach images alongside their text (screenshots, file
 * views of images, MCP image results). The text pipelines filter content
 * parts down to `type === "text"`, which silently dropped those images —
 * the user saw a caption about a picture they could not look at.
 */
export function getObservationImageUrls(event: ObservationEvent): string[] {
  const content = (event.observation as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    return [];
  }
  const urls: string[] = [];
  for (const part of content) {
    if (
      part != null &&
      typeof part === "object" &&
      (part as { type?: unknown }).type === "image"
    ) {
      const imageUrls = (part as { image_urls?: unknown }).image_urls;
      if (Array.isArray(imageUrls)) {
        for (const url of imageUrls) {
          if (typeof url === "string" && url) {
            urls.push(url);
          }
        }
      }
    }
  }
  return urls;
}

/**
 * Wraps an observation's details body, appending its attached images below
 * the text. With no images this is a pass-through, so text-only steps render
 * exactly as before. Workspace-local image paths are rewritten onto the
 * workspace fileserver the same way chat-bubble markdown images are.
 */
export function ObservationDetailsWithImages({
  event,
  children,
}: {
  event: ObservationEvent;
  children: React.ReactNode;
}) {
  const { data: workspaceSession } = useWorkspaceSession();
  const { data: conversation } = useActiveConversation();

  const imageUrls = getObservationImageUrls(event);
  if (imageUrls.length === 0) {
    return <>{children}</>;
  }

  const resolved = imageUrls.map((url) =>
    resolveWorkspaceImageSrc(url, {
      baseUrl: workspaceSession?.baseUrl,
      workingDir: conversation?.workspace?.working_dir,
    }),
  );

  return (
    <div className="flex flex-col gap-2">
      {typeof children === "string" ? (
        <MarkdownRenderer>{children}</MarkdownRenderer>
      ) : (
        children
      )}
      <ImageCarousel size="small" images={resolved} />
    </div>
  );
}
