import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectVercelLink } from "#/utils/vercel-project-link";
import {
  VercelPublishError,
  buildVercelDeployFiles,
  blobToBase64,
  publishProjectToVercel,
} from "./vercel-publish.api";
import type { VercelDeployment } from "./vercel-service.api";

const mocks = vi.hoisted(() => ({
  listArtifacts: vi.fn(),
  downloadArtifact: vi.fn(),
  getStoredToken: vi.fn(),
  createDeployment: vi.fn(),
  waitForDeployment: vi.fn(),
}));

vi.mock("../projects-service/projects-service.api", () => ({
  default: {
    listArtifacts: mocks.listArtifacts,
    downloadArtifact: mocks.downloadArtifact,
  },
}));

vi.mock("./vercel-service.api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./vercel-service.api")>();
  return {
    ...actual,
    VercelService: {
      getStoredToken: mocks.getStoredToken,
      createDeployment: mocks.createDeployment,
      waitForDeployment: mocks.waitForDeployment,
    },
  };
});

const link: ProjectVercelLink = {
  projectId: "prj_1",
  projectName: "demo",
  teamId: null,
  scope: "boss",
  url: null,
  deploymentId: null,
  updatedAt: "2026-12-27T00:00:00.000Z",
};

const ready = (
  overrides: Partial<VercelDeployment> = {},
): VercelDeployment => ({
  id: "dpl_1",
  url: "demo-abc.vercel.app",
  readyState: "READY",
  aliases: ["demo.vercel.app"],
  createdAt: 1,
  errorMessage: null,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("building the deployment files", () => {
  it("base64-encodes each project file", async () => {
    const files = await buildVercelDeployFiles(
      [{ name: "index.html" }],
      async () => new Blob(["hi"]),
    );

    expect(files).toEqual([
      {
        file: "index.html",
        data: await blobToBase64(new Blob(["hi"])),
        encoding: "base64",
      },
    ]);
    expect(files[0].data).toBe("aGk=");
  });

  it("refuses paths that would land outside the site", async () => {
    await expect(
      buildVercelDeployFiles([{ name: "../secret" }], async () => new Blob([])),
    ).rejects.toMatchObject({ code: "invalid-file-name" });
  });

  it("refuses a file over the inline limit", async () => {
    const huge = {
      size: 4 * 1024 * 1024 + 1,
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as Blob;

    await expect(
      buildVercelDeployFiles([{ name: "video.mp4" }], async () => huge),
    ).rejects.toMatchObject({ code: "file-too-large", detail: "video.mp4" });
  });
});

describe("publishing a project", () => {
  it("needs a connected Vercel account", async () => {
    mocks.getStoredToken.mockResolvedValue(null);

    await expect(
      publishProjectToVercel({ projectId: "p1", link }),
    ).rejects.toBeInstanceOf(VercelPublishError);
    expect(mocks.createDeployment).not.toHaveBeenCalled();
  });

  it("needs files in the project", async () => {
    mocks.getStoredToken.mockResolvedValue("tok");
    mocks.listArtifacts.mockResolvedValue([]);

    await expect(
      publishProjectToVercel({ projectId: "p1", link }),
    ).rejects.toMatchObject({ code: "no-files" });
  });

  it("deploys the files to production and returns the live URL", async () => {
    const updates: string[] = [];
    mocks.getStoredToken.mockResolvedValue("tok");
    mocks.listArtifacts.mockResolvedValue([
      { name: "index.html", size: 2, source: "user" },
    ]);
    mocks.downloadArtifact.mockResolvedValue(new Blob(["hi"]));
    mocks.createDeployment.mockResolvedValue(ready({ readyState: "QUEUED" }));
    mocks.waitForDeployment.mockImplementation(
      async (
        _token,
        _id,
        options: { onUpdate?: (d: VercelDeployment) => void },
      ) => {
        options.onUpdate?.(ready({ readyState: "BUILDING" }));
        options.onUpdate?.(ready());
        return ready();
      },
    );

    const result = await publishProjectToVercel({
      projectId: "p1",
      link,
      onUpdate: (update) => updates.push(update.readyState),
    });

    expect(mocks.createDeployment).toHaveBeenCalledWith(
      "tok",
      {
        name: "demo",
        files: [{ file: "index.html", data: "aGk=", encoding: "base64" }],
        target: "production",
      },
      null,
    );
    expect(updates).toEqual(["BUILDING", "READY"]);
    expect(result.url).toBe("https://demo.vercel.app");
  });

  it("reports no live URL when the build fails", async () => {
    mocks.getStoredToken.mockResolvedValue("tok");
    mocks.listArtifacts.mockResolvedValue([
      { name: "index.html", size: 2, source: "user" },
    ]);
    mocks.downloadArtifact.mockResolvedValue(new Blob(["hi"]));
    mocks.createDeployment.mockResolvedValue(ready({ readyState: "QUEUED" }));
    mocks.waitForDeployment.mockResolvedValue(
      ready({
        readyState: "ERROR",
        errorMessage: "Command failed",
        aliases: [],
      }),
    );

    const result = await publishProjectToVercel({ projectId: "p1", link });

    expect(result.url).toBeNull();
    expect(result.deployment.readyState).toBe("ERROR");
  });
});
