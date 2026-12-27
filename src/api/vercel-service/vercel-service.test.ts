import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@openhands/typescript-client";
import VercelService, {
  VercelApiError,
  deploymentSiteUrl,
} from "./vercel-service.api";

const { getSecret, createSecret, deleteSecret } = vi.hoisted(() => ({
  getSecret: vi.fn(),
  createSecret: vi.fn(),
  deleteSecret: vi.fn(),
}));

vi.mock("../secrets-service", () => ({
  SecretsService: { getSecret, createSecret, deleteSecret },
}));

const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
});

describe("VercelService", () => {
  it("reads the account and its teams with the token", async () => {
    fetchMock
      .mockResolvedValueOnce(
        respond({ user: { id: "u1", username: "boss", email: "b@x.dev" } }),
      )
      .mockResolvedValueOnce(
        respond({ teams: [{ id: "team_1", slug: "acme", name: "Acme" }] }),
      );

    const account = await VercelService.getAccount("tok");

    expect(account.user.username).toBe("boss");
    expect(account.teams).toEqual([
      { id: "team_1", slug: "acme", name: "Acme" },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.vercel.com/v2/user");
    expect(init.headers.Authorization).toBe("Bearer tok");
  });

  it("keeps the personal account when the token cannot list teams", async () => {
    fetchMock
      .mockResolvedValueOnce(respond({ user: { id: "u1", username: "boss" } }))
      .mockResolvedValueOnce(
        respond({ error: { code: "forbidden", message: "No" } }, 403),
      );

    const account = await VercelService.getAccount("tok");

    expect(account.user.username).toBe("boss");
    expect(account.teams).toEqual([]);
  });

  it("reports a token Vercel rejects as an invalid token", async () => {
    fetchMock.mockResolvedValueOnce(
      respond(
        {
          error: {
            code: "forbidden",
            message: "Not authorized",
            invalidToken: true,
          },
        },
        403,
      ),
    );

    const error = await VercelService.getAccount("bad").catch((e) => e);

    expect(error).toBeInstanceOf(VercelApiError);
    expect(error.invalidToken).toBe(true);
    expect(error.status).toBe(403);
  });

  it("deploys files inline and reads back the production alias", async () => {
    fetchMock.mockResolvedValueOnce(
      respond({
        id: "dpl_1",
        url: "demo-abc.vercel.app",
        readyState: "QUEUED",
        alias: [],
        created: 1,
      }),
    );

    const deployment = await VercelService.createDeployment(
      "tok",
      {
        name: "demo",
        files: [{ file: "index.html", data: "aGk=", encoding: "base64" }],
      },
      "team_1",
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("/v13/deployments?");
    expect(url).toContain("forceNew=1");
    expect(url).toContain("teamId=team_1");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      name: "demo",
      files: [{ file: "index.html", data: "aGk=", encoding: "base64" }],
      target: "production",
    });
    expect(deployment.id).toBe("dpl_1");
    expect(deploymentSiteUrl(deployment)).toBe("https://demo-abc.vercel.app");
  });

  it("prefers the production alias as the live URL", () => {
    expect(
      deploymentSiteUrl({
        id: "dpl_1",
        url: "demo-abc.vercel.app",
        readyState: "READY",
        aliases: ["demo.vercel.app"],
        createdAt: null,
        errorMessage: null,
      }),
    ).toBe("https://demo.vercel.app");
  });

  it("follows a deployment until it is ready", async () => {
    const updates: string[] = [];
    fetchMock
      .mockResolvedValueOnce(
        respond({ id: "dpl_1", readyState: "QUEUED", alias: [] }),
      )
      .mockResolvedValueOnce(
        respond({ id: "dpl_1", readyState: "BUILDING", alias: [] }),
      )
      .mockResolvedValueOnce(
        respond({
          id: "dpl_1",
          readyState: "READY",
          alias: ["demo.vercel.app"],
        }),
      );

    const deployment = await VercelService.waitForDeployment("tok", "dpl_1", {
      intervalMs: 1,
      onUpdate: (update) => updates.push(update.readyState),
    });

    expect(updates).toEqual(["QUEUED", "BUILDING", "READY"]);
    expect(deploymentSiteUrl(deployment)).toBe("https://demo.vercel.app");
  });

  it("stops when the build fails", async () => {
    fetchMock.mockResolvedValueOnce(
      respond({
        id: "dpl_1",
        readyState: "ERROR",
        errorMessage: "Command failed",
        alias: [],
      }),
    );

    const deployment = await VercelService.waitForDeployment("tok", "dpl_1", {
      intervalMs: 1,
    });

    expect(deployment.readyState).toBe("ERROR");
    expect(deployment.errorMessage).toBe("Command failed");
  });

  it("stores the token as VERCEL_TOKEN and forgets it again", async () => {
    await VercelService.saveToken("tok");
    expect(createSecret).toHaveBeenCalledWith(
      "VERCEL_TOKEN",
      "tok",
      expect.any(String),
    );

    await VercelService.forgetToken();
    expect(deleteSecret).toHaveBeenCalledWith("VERCEL_TOKEN");
  });

  it("has no stored token before one is saved", async () => {
    getSecret.mockRejectedValueOnce(new HttpError(404, "Not Found"));
    await expect(VercelService.getStoredToken()).resolves.toBeNull();

    getSecret.mockResolvedValueOnce("tok");
    await expect(VercelService.getStoredToken()).resolves.toBe("tok");
  });
});
