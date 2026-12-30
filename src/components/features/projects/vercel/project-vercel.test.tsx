import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nKey } from "#/i18n/declaration";
import type {
  VercelAccount,
  VercelDeployment,
} from "#/api/vercel-service/vercel-service.api";
import type { ProjectVercelLink } from "#/utils/vercel-project-link";
import { ProjectVercel } from "./project-vercel";

const mocks = vi.hoisted(() => ({
  useVercelAccount: vi.fn(),
  useProjectVercelLink: vi.fn(),
  useVercelLatestDeployment: vi.fn(),
  useVercelProjects: vi.fn(),
  useProjectArtifacts: vi.fn(),
  getAccount: vi.fn(),
  saveToken: vi.fn(),
  forgetToken: vi.fn(),
  getStoredToken: vi.fn(),
  createProject: vi.fn(),
  listProjects: vi.fn(),
  writeMemory: vi.fn(),
  deleteMemory: vi.fn(),
  publishProjectToVercel: vi.fn(),
}));

vi.mock("#/hooks/query/use-vercel", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("#/hooks/query/use-vercel")>();
  return {
    ...actual,
    useVercelAccount: mocks.useVercelAccount,
    useProjectVercelLink: mocks.useProjectVercelLink,
    useVercelLatestDeployment: mocks.useVercelLatestDeployment,
    useVercelProjects: mocks.useVercelProjects,
  };
});

vi.mock("#/hooks/query/use-projects", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("#/hooks/query/use-projects")>();
  return { ...actual, useProjectArtifacts: mocks.useProjectArtifacts };
});

vi.mock("#/api/projects-service/projects-service.api", () => ({
  default: {
    writeMemory: mocks.writeMemory,
    deleteMemory: mocks.deleteMemory,
  },
}));

vi.mock("#/api/vercel-service/vercel-service.api", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("#/api/vercel-service/vercel-service.api")
    >();
  return {
    ...actual,
    default: {
      getAccount: mocks.getAccount,
      saveToken: mocks.saveToken,
      forgetToken: mocks.forgetToken,
      getStoredToken: mocks.getStoredToken,
      createProject: mocks.createProject,
      listProjects: mocks.listProjects,
    },
    VercelService: {
      getAccount: mocks.getAccount,
      saveToken: mocks.saveToken,
      forgetToken: mocks.forgetToken,
      getStoredToken: mocks.getStoredToken,
      createProject: mocks.createProject,
      listProjects: mocks.listProjects,
    },
  };
});

vi.mock("#/api/vercel-service/vercel-publish.api", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("#/api/vercel-service/vercel-publish.api")
    >();
  return {
    ...actual,
    publishProjectToVercel: mocks.publishProjectToVercel,
  };
});

const account: VercelAccount = {
  user: { id: "u1", username: "boss", name: "Boss", email: "b@x.dev" },
  teams: [],
};

const link: ProjectVercelLink = {
  projectId: "prj_1",
  projectName: "demo-site",
  teamId: null,
  scope: "boss",
  url: null,
  deploymentId: null,
  updatedAt: "2026-12-27T00:00:00.000Z",
};

const deployment: VercelDeployment = {
  id: "dpl_1",
  url: "demo-site-abc.vercel.app",
  readyState: "READY",
  aliases: ["demo-site.vercel.app"],
  createdAt: 1,
  errorMessage: null,
};

function show() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ProjectVercel projectId="p1" projectName="Demo site" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useVercelAccount.mockReturnValue({
    data: null,
    isLoading: false,
    isError: false,
  });
  mocks.useProjectVercelLink.mockReturnValue({
    data: null,
    isLoading: false,
    isError: false,
  });
  mocks.useVercelLatestDeployment.mockReturnValue({ data: null });
  mocks.useVercelProjects.mockReturnValue({
    data: [],
    isLoading: false,
    isError: false,
  });
  mocks.useProjectArtifacts.mockReturnValue({
    data: [{ name: "index.html" }],
    isSuccess: true,
  });
  mocks.getStoredToken.mockResolvedValue("tok");
  mocks.writeMemory.mockResolvedValue({});
  mocks.saveToken.mockResolvedValue(undefined);
  mocks.deleteMemory.mockResolvedValue(undefined);
});

describe("ProjectVercel", () => {
  it("connects an account with a token Vercel accepts", async () => {
    mocks.getAccount.mockResolvedValue(account);
    show();

    fireEvent.change(screen.getByTestId("vercel-token-input"), {
      target: { value: " tok " },
    });
    fireEvent.click(screen.getByTestId("vercel-connect"));

    await waitFor(() => expect(mocks.saveToken).toHaveBeenCalledWith("tok"));
    expect(mocks.getAccount).toHaveBeenCalledWith("tok");
    expect(
      (mocks.saveToken.mock.invocationCallOrder[0] as number) >
        (mocks.getAccount.mock.invocationCallOrder[0] as number),
    ).toBe(true);
  });

  it("does not save a token Vercel rejects", async () => {
    const { VercelApiError } =
      await import("#/api/vercel-service/vercel-service.api");
    mocks.getAccount.mockRejectedValue(
      new VercelApiError("Not authorized", 403, { invalidToken: true }),
    );
    show();

    fireEvent.change(screen.getByTestId("vercel-token-input"), {
      target: { value: "bad" },
    });
    fireEvent.click(screen.getByTestId("vercel-connect"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      I18nKey.VERCEL$TOKEN_INVALID,
    );
    expect(mocks.saveToken).not.toHaveBeenCalled();
  });

  it("links a new Vercel project named after the project", async () => {
    mocks.useVercelAccount.mockReturnValue({
      data: account,
      isLoading: false,
      isError: false,
    });
    mocks.createProject.mockResolvedValue({ id: "prj_2", name: "demo-site" });
    show();

    fireEvent.click(screen.getByTestId("vercel-link"));

    await waitFor(() => expect(mocks.writeMemory).toHaveBeenCalled());
    expect(mocks.createProject).toHaveBeenCalledWith("tok", "demo-site", null);
    const [projectId, name, content] = mocks.writeMemory.mock.calls[0];
    expect(projectId).toBe("p1");
    expect(name).toBe("vercel.md");
    expect(content).toContain('"projectName": "demo-site"');
    expect(content).toContain('"scope": "boss"');
  });

  it("publishes the linked project and shows the live URL", async () => {
    mocks.useVercelAccount.mockReturnValue({
      data: account,
      isLoading: false,
      isError: false,
    });
    mocks.useProjectVercelLink.mockReturnValue({
      data: link,
      isLoading: false,
      isError: false,
    });
    mocks.publishProjectToVercel.mockImplementation(
      async ({ onUpdate }: { onUpdate?: (d: VercelDeployment) => void }) => {
        onUpdate?.(deployment);
        return { deployment, url: "https://demo-site.vercel.app" };
      },
    );
    show();

    expect(screen.getByTestId("vercel-project-name")).toHaveTextContent(
      "demo-site",
    );
    await act(async () => {
      fireEvent.click(screen.getByTestId("vercel-publish"));
    });

    expect(await screen.findByTestId("vercel-live-url")).toHaveAttribute(
      "href",
      "https://demo-site.vercel.app",
    );
    expect(mocks.publishProjectToVercel).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "p1", link }),
    );
    await waitFor(() => expect(mocks.writeMemory).toHaveBeenCalled());
    expect(mocks.writeMemory.mock.calls[0][2]).toContain(
      "https://demo-site.vercel.app",
    );
  });

  it("waits for files before publishing", () => {
    mocks.useVercelAccount.mockReturnValue({
      data: account,
      isLoading: false,
      isError: false,
    });
    mocks.useProjectVercelLink.mockReturnValue({
      data: link,
      isLoading: false,
      isError: false,
    });
    mocks.useProjectArtifacts.mockReturnValue({ data: [], isSuccess: true });
    show();

    expect(screen.getByTestId("vercel-publish")).toBeDisabled();
    expect(screen.getByText(I18nKey.VERCEL$NO_FILES)).toBeInTheDocument();
  });

  it("unlinks the Vercel project from the project's memory", async () => {
    mocks.useVercelAccount.mockReturnValue({
      data: account,
      isLoading: false,
      isError: false,
    });
    mocks.useProjectVercelLink.mockReturnValue({
      data: link,
      isLoading: false,
      isError: false,
    });
    show();

    fireEvent.click(screen.getByTestId("vercel-unlink"));

    await waitFor(() =>
      expect(mocks.deleteMemory).toHaveBeenCalledWith("p1", "vercel.md"),
    );
  });
});
