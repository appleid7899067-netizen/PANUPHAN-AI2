/**
 * A project's link to a Vercel project lives in the project's own memory, as
 * `vercel.md`, so it is stored on the server with the rest of the project and
 * its conversations can read where the project deploys.
 */
export const VERCEL_LINK_MEMORY_FILE = "vercel.md";

export interface ProjectVercelLink {
  /** The Vercel project id, `prj_…`. */
  projectId: string;
  /** The Vercel project name: also the deployment name. */
  projectName: string;
  /** The team the project lives in; null for a personal project. */
  teamId: string | null;
  /** Who owns it, for display: the username or the team slug. */
  scope: string | null;
  /** Production URL of the last publish, once there is one. */
  url: string | null;
  deploymentId: string | null;
  updatedAt: string;
}

const JSON_BLOCK = /```json\s*\n([\s\S]*?)\n```/;

const text = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

export function parseProjectVercelLink(
  content: string,
): ProjectVercelLink | null {
  const match = JSON_BLOCK.exec(content);
  if (!match) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(match[1]);
  } catch {
    return null;
  }
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const projectId = text(record.projectId);
  const projectName = text(record.projectName);
  if (!projectId || !projectName) return null;
  return {
    projectId,
    projectName,
    teamId: text(record.teamId),
    scope: text(record.scope),
    url: text(record.url),
    deploymentId: text(record.deploymentId),
    updatedAt: text(record.updatedAt) ?? "",
  };
}

export function serializeProjectVercelLink(link: ProjectVercelLink): string {
  const where = link.scope ? ` in ${link.scope}` : "";
  return [
    "# Vercel",
    "",
    `This project publishes to the Vercel project \`${link.projectName}\`${where}.`,
    "",
    "```json",
    JSON.stringify(link, null, 2),
    "```",
    "",
  ].join("\n");
}

/**
 * A Vercel project name from a project's name: Vercel allows lowercase
 * letters, digits, `.`, `_` and `-` only.
 */
export function suggestVercelProjectName(projectName: string): string {
  const slug = projectName
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^[-._]+/, "")
    .slice(0, 50)
    .replace(/[-._]+$/, "");
  return slug || "panuphan-project";
}
