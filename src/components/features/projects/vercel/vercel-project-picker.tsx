import React from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BrandButton } from "#/components/features/settings/brand-button";
import { I18nKey } from "#/i18n/declaration";
import ProjectsService from "#/api/projects-service/projects-service.api";
import VercelService, {
  type VercelAccount,
} from "#/api/vercel-service/vercel-service.api";
import { useActiveBackend } from "#/contexts/active-backend-context";
import { projectsQueryRoot } from "#/hooks/query/use-projects";
import { useVercelProjects, vercelQueryRoot } from "#/hooks/query/use-vercel";
import { formControlFieldClassName } from "#/utils/form-control-classes";
import {
  VERCEL_LINK_MEMORY_FILE,
  serializeProjectVercelLink,
  suggestVercelProjectName,
  type ProjectVercelLink,
} from "#/utils/vercel-project-link";
import { cn } from "#/utils/utils";
import { vercelErrorMessage } from "./vercel-error-message";

const NEW_PROJECT = "__new__";

interface VercelProjectPickerProps {
  projectId: string;
  projectName: string;
  account: VercelAccount;
}

/**
 * Choose which Vercel project this project publishes to: an existing one in
 * the account (or a team), or a new one named after the project.
 */
export function VercelProjectPicker({
  projectId,
  projectName,
  account,
}: VercelProjectPickerProps) {
  const { t } = useTranslation("openhands");
  const queryClient = useQueryClient();
  const { backend } = useActiveBackend();
  const suggestedName = suggestVercelProjectName(projectName);
  const teams = account.teams;
  const [teamId, setTeamId] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState(NEW_PROJECT);
  const projects = useVercelProjects(teamId, true);
  const options = projects.data ?? [];

  React.useEffect(() => {
    if (!projects.data) return;
    const match = projects.data.find((item) => item.name === suggestedName);
    setSelected(match ? match.id : NEW_PROJECT);
  }, [projects.data, suggestedName]);

  const linkProject = useMutation({
    mutationFn: async (): Promise<ProjectVercelLink> => {
      const token = await VercelService.getStoredToken();
      if (!token) throw new Error("Connect Vercel first.");
      const existing = options.find((item) => item.id === selected);
      const target =
        selected === NEW_PROJECT
          ? await VercelService.createProject(token, suggestedName, teamId)
          : existing;
      if (!target) throw new Error("Pick a Vercel project to link.");
      const scope = teamId
        ? (teams.find((team) => team.id === teamId)?.slug ?? null)
        : account.user.username;
      const link: ProjectVercelLink = {
        projectId: target.id,
        projectName: target.name,
        teamId,
        scope,
        url: null,
        deploymentId: null,
        updatedAt: new Date().toISOString(),
      };
      await ProjectsService.writeMemory(
        projectId,
        VERCEL_LINK_MEMORY_FILE,
        serializeProjectVercelLink(link),
      );
      return link;
    },
    meta: { disableToast: true },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: vercelQueryRoot(backend) });
      queryClient.invalidateQueries({ queryKey: projectsQueryRoot(backend) });
    },
  });

  const busy = linkProject.isPending || projects.isLoading;

  return (
    <div
      data-testid="vercel-project-picker"
      className="flex flex-col gap-3 rounded-lg border border-control bg-base-secondary px-4 py-3"
    >
      <p className="text-sm text-muted">{t(I18nKey.VERCEL$CHOOSE)}</p>
      <div className="flex flex-wrap items-end gap-3">
        {teams.length > 0 ? (
          <label className="flex flex-col gap-1 text-xs text-muted">
            {t(I18nKey.VERCEL$SCOPE)}
            <select
              data-testid="vercel-scope-select"
              className={cn(formControlFieldClassName, "h-9 w-48")}
              value={teamId ?? ""}
              disabled={busy}
              onChange={(event) => setTeamId(event.target.value || null)}
            >
              <option value="">{account.user.username}</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="flex flex-col gap-1 text-xs text-muted">
          {t(I18nKey.VERCEL$PROJECT)}
          <select
            data-testid="vercel-project-select"
            className={cn(formControlFieldClassName, "h-9 w-64 max-w-full")}
            value={selected}
            disabled={busy}
            onChange={(event) => setSelected(event.target.value)}
          >
            <option value={NEW_PROJECT}>
              {t(I18nKey.VERCEL$CREATE_NEW, { name: suggestedName })}
            </option>
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <BrandButton
          testId="vercel-link"
          type="button"
          variant="primary"
          isDisabled={busy}
          aria-busy={linkProject.isPending}
          onClick={() => linkProject.mutate()}
        >
          {t(I18nKey.VERCEL$LINK)}
        </BrandButton>
      </div>
      {projects.isError ? (
        <p role="alert" className="text-sm text-danger">
          {vercelErrorMessage(projects.error, t)}
        </p>
      ) : null}
      {linkProject.isError ? (
        <p role="alert" className="text-sm text-danger">
          {vercelErrorMessage(linkProject.error, t)}
        </p>
      ) : null}
    </div>
  );
}
