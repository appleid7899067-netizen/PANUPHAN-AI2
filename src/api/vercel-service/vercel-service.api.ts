/**
 * VercelService talks to the public Vercel REST API (api.vercel.com) for the
 * project "publish to Vercel" flow, like v0: connect a Vercel account once
 * (the token is stored in the agent-server's secrets as VERCEL_TOKEN, which
 * the Vercel CLI also reads), link a Vercel project, then deploy the
 * project's files as a production deployment.
 *
 * The Vercel API allows browser requests (CORS `*` with the Authorization
 * header), so the deploy runs straight from the client.
 */
import { SecretsService } from "../secrets-service";
import { isSdkHttpStatusError } from "../agent-server-compatibility";

export const VERCEL_API_BASE = "https://api.vercel.com";
export const VERCEL_TOKEN_SECRET = "VERCEL_TOKEN";

export type VercelDeploymentState =
  | "QUEUED"
  | "INITIALIZING"
  | "BUILDING"
  | "READY"
  | "ERROR"
  | "CANCELED"
  | "BLOCKED";

const FINISHED_STATES: readonly VercelDeploymentState[] = [
  "READY",
  "ERROR",
  "CANCELED",
  "BLOCKED",
];

export interface VercelUser {
  id: string;
  username: string;
  name: string | null;
  email: string | null;
}

export interface VercelTeam {
  id: string;
  slug: string;
  name: string;
}

export interface VercelAccount {
  user: VercelUser;
  teams: VercelTeam[];
}

export interface VercelProjectRef {
  id: string;
  name: string;
}

export interface VercelDeployment {
  id: string;
  /** The deployment's own hostname, without the scheme. */
  url: string | null;
  readyState: VercelDeploymentState;
  /** Production aliases, such as `my-site.vercel.app`. */
  aliases: string[];
  createdAt: number | null;
  errorMessage: string | null;
}

/** A file inlined into the deployment request. */
export interface VercelDeployFile {
  file: string;
  data: string;
  encoding: "base64";
}

export class VercelApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  /** Vercel answered 403 because the token is wrong or revoked. */
  readonly invalidToken: boolean;

  constructor(
    message: string,
    status: number,
    options: { code?: string | null; invalidToken?: boolean } = {},
  ) {
    super(message);
    this.name = "VercelApiError";
    this.status = status;
    this.code = options.code ?? null;
    this.invalidToken = options.invalidToken ?? false;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asString = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

function readError(payload: unknown): {
  message: string | null;
  code: string | null;
  invalidToken: boolean;
} {
  if (!isRecord(payload) || !isRecord(payload.error)) {
    return { message: null, code: null, invalidToken: false };
  }
  return {
    message: asString(payload.error.message),
    code: asString(payload.error.code),
    invalidToken: payload.error.invalidToken === true,
  };
}

function withQuery(path: string, query: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

async function apiFetch(
  token: string,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${VERCEL_API_BASE}${path}`, {
      method: init.method ?? "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new VercelApiError(`Could not reach Vercel: ${reason}`, 0, {
      code: "network_error",
    });
  }
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  if (!response.ok) {
    const { message, code, invalidToken } = readError(payload);
    throw new VercelApiError(
      message ?? `Vercel API request failed (${response.status})`,
      response.status,
      { code, invalidToken },
    );
  }
  return payload;
}

function toDeployment(raw: unknown): VercelDeployment {
  const record = isRecord(raw) ? raw : {};
  const id = asString(record.id) ?? asString(record.uid) ?? "";
  const state = asString(record.readyState) ?? asString(record.state);
  const createdAt =
    typeof record.created === "number"
      ? record.created
      : typeof record.createdAt === "number"
        ? record.createdAt
        : null;
  return {
    id,
    url: asString(record.url),
    readyState: (state ?? "QUEUED") as VercelDeploymentState,
    aliases: Array.isArray(record.alias)
      ? record.alias.filter(
          (alias): alias is string => typeof alias === "string",
        )
      : [],
    createdAt,
    errorMessage: asString(record.errorMessage),
  };
}

/** The hostname production serves: the first alias, else the deployment's own. */
export function deploymentHost(deployment: VercelDeployment): string | null {
  return deployment.aliases[0] ?? deployment.url;
}

/** A deployment's public URL, with the scheme Vercel's payloads leave out. */
export function deploymentSiteUrl(deployment: VercelDeployment): string | null {
  const host = deploymentHost(deployment);
  return host ? `https://${host}` : null;
}

export function isFinishedDeployment(deployment: VercelDeployment): boolean {
  return FINISHED_STATES.includes(deployment.readyState);
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export class VercelService {
  /** The stored Vercel token, or null when no account is connected. */
  static async getStoredToken(): Promise<string | null> {
    try {
      const value = await SecretsService.getSecret(VERCEL_TOKEN_SECRET);
      return value.trim() || null;
    } catch (error) {
      if (isSdkHttpStatusError(error, 404)) return null;
      throw error;
    }
  }

  static async saveToken(token: string): Promise<void> {
    await SecretsService.createSecret(
      VERCEL_TOKEN_SECRET,
      token,
      "Vercel access token: publish projects and run the Vercel CLI",
    );
  }

  static async forgetToken(): Promise<void> {
    await SecretsService.deleteSecret(VERCEL_TOKEN_SECRET);
  }

  /** The account a token belongs to, with the teams it can deploy to. */
  static async getAccount(token: string): Promise<VercelAccount> {
    const userPayload = await apiFetch(token, "/v2/user");
    const userRecord =
      isRecord(userPayload) && isRecord(userPayload.user)
        ? userPayload.user
        : {};
    const user: VercelUser = {
      id: asString(userRecord.id) ?? "",
      username:
        asString(userRecord.username) ?? asString(userRecord.email) ?? "",
      name: asString(userRecord.name),
      email: asString(userRecord.email),
    };
    // A token scoped to one team may not list teams; the personal account
    // still works, so an unavailable team list is not an error.
    let teams: VercelTeam[] = [];
    try {
      const teamPayload = await apiFetch(token, "/v2/teams?limit=50");
      const rawTeams =
        isRecord(teamPayload) && Array.isArray(teamPayload.teams)
          ? teamPayload.teams
          : [];
      teams = rawTeams.flatMap((raw): VercelTeam[] => {
        if (!isRecord(raw)) return [];
        const id = asString(raw.id);
        const slug = asString(raw.slug);
        if (!id || !slug) return [];
        return [{ id, slug, name: asString(raw.name) ?? slug }];
      });
    } catch {
      teams = [];
    }
    return { user, teams };
  }

  /** The scope's projects, newest first. */
  static async listProjects(
    token: string,
    teamId?: string | null,
  ): Promise<VercelProjectRef[]> {
    const payload = await apiFetch(
      token,
      withQuery("/v9/projects", {
        limit: "100",
        teamId: teamId ?? undefined,
      }),
    );
    const rawProjects =
      isRecord(payload) && Array.isArray(payload.projects)
        ? payload.projects
        : [];
    return rawProjects.flatMap((raw): VercelProjectRef[] => {
      if (!isRecord(raw)) return [];
      const id = asString(raw.id);
      const name = asString(raw.name);
      return id && name ? [{ id, name }] : [];
    });
  }

  /** Create an empty static project, so the first deploy has no build step. */
  static async createProject(
    token: string,
    name: string,
    teamId?: string | null,
  ): Promise<VercelProjectRef> {
    const payload = await apiFetch(
      token,
      withQuery("/v11/projects", { teamId: teamId ?? undefined }),
      { method: "POST", body: { name, framework: null } },
    );
    const id = isRecord(payload) ? asString(payload.id) : null;
    const createdName = isRecord(payload) ? asString(payload.name) : null;
    if (!id || !createdName) {
      throw new VercelApiError("Vercel did not return the new project", 200);
    }
    return { id, name: createdName };
  }

  static async createDeployment(
    token: string,
    request: {
      name: string;
      files: VercelDeployFile[];
      target?: "production" | "preview";
    },
    teamId?: string | null,
  ): Promise<VercelDeployment> {
    const payload = await apiFetch(
      token,
      withQuery("/v13/deployments", {
        forceNew: "1",
        skipAutoDetectionConfirmation: "1",
        teamId: teamId ?? undefined,
      }),
      {
        method: "POST",
        body: {
          name: request.name,
          files: request.files,
          target: request.target ?? "production",
        },
      },
    );
    return toDeployment(payload);
  }

  static async getDeployment(
    token: string,
    deploymentId: string,
    teamId?: string | null,
  ): Promise<VercelDeployment> {
    const payload = await apiFetch(
      token,
      withQuery(`/v13/deployments/${encodeURIComponent(deploymentId)}`, {
        teamId: teamId ?? undefined,
      }),
    );
    return toDeployment(payload);
  }

  /** The newest deployment of a project, optionally for one target. */
  static async listDeployments(
    token: string,
    projectId: string,
    options: {
      teamId?: string | null;
      target?: "production" | "preview";
      limit?: number;
    } = {},
  ): Promise<VercelDeployment[]> {
    const payload = await apiFetch(
      token,
      withQuery("/v7/deployments", {
        projectId,
        limit: String(options.limit ?? 5),
        target: options.target,
        teamId: options.teamId ?? undefined,
      }),
    );
    const rawDeployments =
      isRecord(payload) && Array.isArray(payload.deployments)
        ? payload.deployments
        : [];
    return rawDeployments.map(toDeployment);
  }

  /**
   * Poll a deployment until it settles. `onUpdate` hears every state, so the
   * UI can show QUEUED → BUILDING → READY as it happens.
   */
  static async waitForDeployment(
    token: string,
    deploymentId: string,
    options: {
      teamId?: string | null;
      onUpdate?: (deployment: VercelDeployment) => void;
      intervalMs?: number;
      timeoutMs?: number;
    } = {},
  ): Promise<VercelDeployment> {
    const intervalMs = options.intervalMs ?? 2_000;
    const timeoutMs = options.timeoutMs ?? 240_000;
    const deadline = Date.now() + timeoutMs;
    let current = await this.getDeployment(token, deploymentId, options.teamId);
    options.onUpdate?.(current);
    while (!isFinishedDeployment(current)) {
      if (Date.now() >= deadline) {
        throw new VercelApiError(
          "The deployment is still building. Check it on vercel.com.",
          0,
          { code: "timeout" },
        );
      }
      await sleep(intervalMs);
      current = await this.getDeployment(token, deploymentId, options.teamId);
      options.onUpdate?.(current);
    }
    return current;
  }
}

export default VercelService;
