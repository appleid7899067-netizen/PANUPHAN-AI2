/**
 * Resolve an image reference found in agent output to a loadable URL.
 *
 * Agents embed images in their replies as markdown pointing at files on the
 * agent server's disk — a workspace-relative path (`images/cat.png`), an
 * absolute server path (`/workspace/project/images/cat.png`), or a `file://`
 * URL. None of those are fetchable by the browser as written: a relative or
 * absolute path resolves against the Canvas origin (a different host than the
 * agent server when Canvas is served separately, e.g. from Vercel), and
 * `file://` is blocked outright. The workspace static fileserver is the one
 * route the browser can load (see `useWorkspaceSession`), so local paths are
 * rewritten onto its base URL here.
 *
 * Remote (`http(s)://`), inline (`data:`) and `blob:` sources already load
 * as written and pass through untouched, as does everything when no workspace
 * session base URL is available yet (cloud backends, session still minting) —
 * those degrade to the previous behaviour instead of breaking outright.
 */

export interface WorkspaceImageResolveOptions {
  /** Workspace fileserver base URL from `useWorkspaceSession` (ends in `/`). */
  baseUrl?: string | null;
  /** Conversation working directory, used to relativize absolute paths. */
  workingDir?: string | null;
}

const PASS_THROUGH_SCHEMES = ["http://", "https://", "data:", "blob:"];

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** Join a workspace-relative path onto the fileserver base, per-segment encoded. */
function joinWorkspacePath(baseUrl: string, relativePath: string): string {
  const cleaned = relativePath.replace(/^\/+/, "");
  if (!cleaned) return baseUrl;
  const encoded = cleaned
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(safeDecode(segment)))
    .join("/");
  return `${baseUrl}${encoded}`;
}

/**
 * Strip a `file://` prefix down to the plain filesystem path. Anything that
 * does not parse back to an absolute path is returned unchanged so the
 * caller's other handling (or the browser) sees the original reference.
 */
export function fileUrlToPath(src: string): string {
  if (!/^file:\/\//i.test(src)) {
    return src;
  }
  try {
    const url = new URL(src);
    const host = url.hostname;
    // file://host/path is a UNC-style reference; only an empty host or
    // localhost names a path on the agent server's own disk.
    if (host && host !== "localhost") {
      return src;
    }
    return safeDecode(url.pathname);
  } catch {
    return src.replace(/^file:\/\//i, "");
  }
}

export function resolveWorkspaceImageSrc(
  src: string,
  options: WorkspaceImageResolveOptions,
): string {
  const trimmed = src.trim();
  if (!trimmed) {
    return src;
  }

  const lower = trimmed.toLowerCase();
  if (PASS_THROUGH_SCHEMES.some((scheme) => lower.startsWith(scheme))) {
    return src;
  }

  const path = safeDecode(fileUrlToPath(trimmed));
  const { baseUrl, workingDir } = options;
  if (!baseUrl) {
    // No fileserver to rewrite onto: hand back the bare path (never a
    // `file://` URL, which no browser will load from an http(s) page).
    return path;
  }

  let relative = path.replace(/^\.\//, "");
  const root = workingDir?.trim().replace(/\/+$/, "");
  if (root && (relative === root || relative.startsWith(`${root}/`))) {
    relative = relative.slice(root.length);
  }

  return joinWorkspacePath(baseUrl, relative);
}
