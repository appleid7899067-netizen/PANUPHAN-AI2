import { useQuery } from "@tanstack/react-query";
import { isSdkHttpStatusError } from "#/api/agent-server-compatibility";
import ProjectsService from "#/api/projects-service/projects-service.api";
import VercelService, {
  type VercelAccount,
  type VercelDeployment,
  type VercelProjectRef,
} from "#/api/vercel-service/vercel-service.api";
import { useActiveBackend } from "#/contexts/active-backend-context";
import {
  VERCEL_LINK_MEMORY_FILE,
  parseProjectVercelLink,
  type ProjectVercelLink,
} from "#/utils/vercel-project-link";

/** Every Vercel query names its backend, like the projects' own queries. */
export const vercelQueryRoot = (backend: {
  id: string;
  connectionRevision?: number;
}) => ["vercel", backend.id, backend.connectionRevision ?? 0] as const;

/** The connected Vercel account: null while no token is saved. */
export function useVercelAccount() {
  const { backend } = useActiveBackend();
  return useQuery<VercelAccount | null>({
    queryKey: [...vercelQueryRoot(backend), "account"],
    queryFn: async () => {
      const token = await VercelService.getStoredToken();
      if (!token) return null;
      return VercelService.getAccount(token);
    },
    enabled: backend.kind === "local",
    staleTime: 60_000,
    retry: false,
    meta: { disableToast: true },
  });
}

/** The account's projects in one scope: personal when `teamId` is null. */
export function useVercelProjects(teamId: string | null, enabled: boolean) {
  const { backend } = useActiveBackend();
  return useQuery<VercelProjectRef[]>({
    queryKey: [...vercelQueryRoot(backend), "projects", teamId],
    queryFn: async () => {
      const token = await VercelService.getStoredToken();
      if (!token) return [];
      return VercelService.listProjects(token, teamId);
    },
    enabled,
    staleTime: 30_000,
    retry: false,
    meta: { disableToast: true },
  });
}

/** The project's link to a Vercel project, kept in its `vercel.md` memory. */
export function useProjectVercelLink(projectId: string | undefined) {
  const { backend } = useActiveBackend();
  return useQuery<ProjectVercelLink | null>({
    queryKey: [...vercelQueryRoot(backend), "link", projectId],
    queryFn: async () => {
      try {
        const content = await ProjectsService.readMemory(
          projectId!,
          VERCEL_LINK_MEMORY_FILE,
        );
        return parseProjectVercelLink(content);
      } catch (error) {
        if (isSdkHttpStatusError(error, 404)) return null;
        throw error;
      }
    },
    enabled: !!projectId,
    staleTime: 10_000,
    meta: { disableToast: true },
  });
}

/** The linked project's newest production deployment, when it has one. */
export function useVercelLatestDeployment(
  link: ProjectVercelLink | null | undefined,
) {
  const { backend } = useActiveBackend();
  return useQuery<VercelDeployment | null>({
    queryKey: [...vercelQueryRoot(backend), "latest", link],
    queryFn: async () => {
      const token = await VercelService.getStoredToken();
      if (!token || !link) return null;
      const deployments = await VercelService.listDeployments(
        token,
        link.projectId,
        { teamId: link.teamId, target: "production", limit: 1 },
      );
      return deployments[0] ?? null;
    },
    enabled: Boolean(link),
    staleTime: 30_000,
    retry: false,
    meta: { disableToast: true },
  });
}
