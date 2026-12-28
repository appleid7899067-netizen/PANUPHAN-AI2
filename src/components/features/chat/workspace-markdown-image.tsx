import React from "react";
import type { ExtraProps } from "react-markdown";
import { useActiveConversation } from "#/hooks/query/use-active-conversation";
import { useWorkspaceSession } from "#/hooks/query/use-workspace-session";
import { resolveWorkspaceImageSrc } from "#/utils/workspace-image-url";
import { ImageLightbox } from "../images/image-lightbox";

type WorkspaceMarkdownImageProps = React.ImgHTMLAttributes<HTMLImageElement> &
  ExtraProps;

/**
 * Markdown image renderer for chat bubbles.
 *
 * Agents embed generated images as workspace file paths (`images/x.png`,
 * `/workspace/project/x.png`, `file://…`), which the browser cannot load
 * from the Canvas origin. Local paths are rewritten onto the workspace
 * fileserver (see `resolveWorkspaceImageSrc`); remote and inline sources
 * render as written. Clicking opens the full-size lightbox, matching how
 * user-attached images behave.
 */
export function WorkspaceMarkdownImage({
  node: _node,
  src,
  alt,
  title,
  loading,
  width,
  height,
  ...rest
}: WorkspaceMarkdownImageProps) {
  const { data: workspaceSession } = useWorkspaceSession();
  const { data: conversation } = useActiveConversation();
  const [expanded, setExpanded] = React.useState(false);

  const resolvedSrc = resolveWorkspaceImageSrc(src ?? "", {
    baseUrl: workspaceSession?.baseUrl,
    workingDir: conversation?.workspace?.working_dir,
  });

  if (!resolvedSrc) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        className="my-2 block h-auto max-w-full cursor-zoom-in"
        onClick={() => setExpanded(true)}
      >
        <img
          {...rest}
          src={resolvedSrc}
          alt={alt ?? ""}
          title={title}
          width={width}
          height={height}
          loading={loading ?? "lazy"}
          data-testid="workspace-markdown-image"
          className="h-auto max-w-full rounded-md"
        />
      </button>
      {expanded && (
        <ImageLightbox src={resolvedSrc} onClose={() => setExpanded(false)} />
      )}
    </>
  );
}
