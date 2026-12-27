/**
 * Publishing a project to Vercel: the project's files (its artifacts) are
 * inlined into one deployment request, and the deployment is followed until
 * Vercel settles it. This is what the "Publish" button on the project page
 * runs; the token and the linked Vercel project come from the caller.
 */
import ProjectsService from "../projects-service/projects-service.api";
import {
  VercelService,
  deploymentSiteUrl,
  type VercelDeployFile,
  type VercelDeployment,
} from "./vercel-service.api";
import type { ProjectVercelLink } from "#/utils/vercel-project-link";

/** Inlined files travel in the request body, so keep each one small. */
export const VERCEL_MAX_FILE_BYTES = 4 * 1024 * 1024;
export const VERCEL_MAX_TOTAL_BYTES = 32 * 1024 * 1024;

export type VercelPublishErrorCode =
  | "token-missing"
  | "no-files"
  | "invalid-file-name"
  | "file-too-large"
  | "total-too-large";

export class VercelPublishError extends Error {
  readonly code: VercelPublishErrorCode;
  /** The file the error is about, when there is one. */
  readonly detail: string | null;

  constructor(
    code: VercelPublishErrorCode,
    message: string,
    detail: string | null = null,
  ) {
    super(message);
    this.name = "VercelPublishError";
    this.code = code;
    this.detail = detail;
  }
}

export interface PublishResult {
  deployment: VercelDeployment;
  /** The live production URL once the deployment is READY. */
  url: string | null;
}

export function formatMegabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / (1024 * 1024)))} MB`;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunkSize = 0x8000;
  let binary = "";
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function isDeployablePath(name: string): boolean {
  if (!name || name.startsWith("/") || name.startsWith("./")) return false;
  if (name.includes("\\")) return false;
  return !name.split("/").some((part) => part === "" || part === "..");
}

export async function buildVercelDeployFiles(
  artifacts: readonly { name: string }[],
  load: (name: string) => Promise<Blob>,
): Promise<VercelDeployFile[]> {
  const files: VercelDeployFile[] = [];
  let total = 0;
  for (const artifact of artifacts) {
    if (!isDeployablePath(artifact.name)) {
      throw new VercelPublishError(
        "invalid-file-name",
        `"${artifact.name}" is not a valid file path to deploy`,
        artifact.name,
      );
    }
    const blob = await load(artifact.name);
    if (blob.size > VERCEL_MAX_FILE_BYTES) {
      throw new VercelPublishError(
        "file-too-large",
        `${artifact.name} is larger than ${formatMegabytes(VERCEL_MAX_FILE_BYTES)}`,
        artifact.name,
      );
    }
    total += blob.size;
    if (total > VERCEL_MAX_TOTAL_BYTES) {
      throw new VercelPublishError(
        "total-too-large",
        `The project is larger than ${formatMegabytes(VERCEL_MAX_TOTAL_BYTES)}`,
      );
    }
    files.push({
      file: artifact.name,
      data: await blobToBase64(blob),
      encoding: "base64",
    });
  }
  return files;
}

/**
 * Deploy the project's files to its linked Vercel project, production.
 * `onUpdate` hears every deployment state while the build runs.
 */
export async function publishProjectToVercel({
  projectId,
  link,
  onUpdate,
}: {
  projectId: string;
  link: ProjectVercelLink;
  onUpdate?: (deployment: VercelDeployment) => void;
}): Promise<PublishResult> {
  const token = await VercelService.getStoredToken();
  if (!token) {
    throw new VercelPublishError(
      "token-missing",
      "Connect a Vercel account before publishing",
    );
  }
  const artifacts = await ProjectsService.listArtifacts(projectId);
  if (artifacts.length === 0) {
    throw new VercelPublishError(
      "no-files",
      "Add files to this project before publishing",
    );
  }
  const files = await buildVercelDeployFiles(artifacts, (name) =>
    ProjectsService.downloadArtifact(projectId, name),
  );
  const created = await VercelService.createDeployment(
    token,
    { name: link.projectName, files, target: "production" },
    link.teamId,
  );
  const deployment = await VercelService.waitForDeployment(token, created.id, {
    teamId: link.teamId,
    onUpdate,
  });
  return {
    deployment,
    url:
      deployment.readyState === "READY" ? deploymentSiteUrl(deployment) : null,
  };
}
