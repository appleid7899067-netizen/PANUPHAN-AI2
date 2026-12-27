import React from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Upload } from "lucide-react";
import { BrandButton } from "#/components/features/settings/brand-button";
import { I18nKey } from "#/i18n/declaration";
import ProjectsService from "#/api/projects-service/projects-service.api";
import {
  deploymentSiteUrl,
  type VercelDeployment,
} from "#/api/vercel-service/vercel-service.api";
import { publishProjectToVercel } from "#/api/vercel-service/vercel-publish.api";
import { useActiveBackend } from "#/contexts/active-backend-context";
import {
  projectsQueryRoot,
  useProjectArtifacts,
} from "#/hooks/query/use-projects";
import {
  useVercelLatestDeployment,
  vercelQueryRoot,
} from "#/hooks/query/use-vercel";
import {
  VERCEL_LINK_MEMORY_FILE,
  serializeProjectVercelLink,
  type ProjectVercelLink,
} from "#/utils/vercel-project-link";
import { cn } from "#/utils/utils";
import { VercelMark } from "./vercel-mark";
import { vercelErrorMessage } from "./vercel-error-message";

interface VercelPublishPanelProps {
  projectId: string;
  link: ProjectVercelLink;
  isUnlinking: boolean;
  onUnlink: () => void;
}

/**
 * The linked Vercel project: its live URL, the latest deployment's state, and
 * the button that publishes the project's files as a production deployment.
 */
export function VercelPublishPanel({
  projectId,
  link,
  isUnlinking,
  onUnlink,
}: VercelPublishPanelProps) {
  const { t } = useTranslation("openhands");
  const queryClient = useQueryClient();
  const { backend } = useActiveBackend();
  const artifacts = useProjectArtifacts(projectId);
  const latest = useVercelLatestDeployment(link);
  const [publishState, setPublishState] =
    React.useState<VercelDeployment | null>(null);
  const hasFiles = (artifacts.data?.length ?? 0) > 0;

  const publish = useMutation({
    mutationFn: () =>
      publishProjectToVercel({
        projectId,
        link,
        onUpdate: setPublishState,
      }),
    meta: { disableToast: true },
    onSuccess: (result) => {
      if (!result.url) return;
      const next: ProjectVercelLink = {
        ...link,
        url: result.url,
        deploymentId: result.deployment.id,
        updatedAt: new Date().toISOString(),
      };
      // The site is live whether or not remembering its URL succeeds.
      void ProjectsService.writeMemory(
        projectId,
        VERCEL_LINK_MEMORY_FILE,
        serializeProjectVercelLink(next),
      ).catch(() => undefined);
      queryClient.invalidateQueries({ queryKey: vercelQueryRoot(backend) });
      queryClient.invalidateQueries({ queryKey: projectsQueryRoot(backend) });
    },
  });

  const deployment = publishState ?? latest.data ?? null;
  const liveUrl =
    deployment?.readyState === "READY"
      ? deploymentSiteUrl(deployment)
      : link.url;
  const showState =
    deployment !== null &&
    (publish.isPending || deployment.readyState !== "READY");
  const stateFailed =
    deployment !== null &&
    (deployment.readyState === "ERROR" ||
      deployment.readyState === "CANCELED" ||
      deployment.readyState === "BLOCKED");

  return (
    <div
      data-testid="vercel-publish-panel"
      className="flex flex-col gap-3 rounded-lg border border-control bg-base-secondary px-4 py-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <VercelMark size={12} />
            <span className="truncate" data-testid="vercel-project-name">
              {link.projectName}
            </span>
          </p>
          <p className="text-xs text-muted">
            {link.scope
              ? `${t(I18nKey.VERCEL$TITLE)} · ${link.scope}`
              : t(I18nKey.VERCEL$TITLE)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BrandButton
            testId="vercel-publish"
            type="button"
            variant="primary"
            isDisabled={publish.isPending || !hasFiles}
            aria-busy={publish.isPending}
            startContent={<Upload width={14} height={14} aria-hidden />}
            onClick={() => {
              setPublishState(null);
              publish.mutate();
            }}
          >
            {publish.isPending
              ? t(I18nKey.VERCEL$PUBLISHING)
              : t(I18nKey.VERCEL$PUBLISH)}
          </BrandButton>
          <BrandButton
            testId="vercel-unlink"
            type="button"
            variant="secondary"
            isDisabled={publish.isPending || isUnlinking}
            aria-busy={isUnlinking}
            onClick={onUnlink}
          >
            {t(I18nKey.VERCEL$UNLINK)}
          </BrandButton>
        </div>
      </div>

      {liveUrl ? (
        <a
          data-testid="vercel-live-url"
          href={liveUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex w-fit items-center gap-1 text-sm text-link underline"
        >
          {liveUrl}
          <ExternalLink width={12} height={12} aria-hidden />
        </a>
      ) : null}

      {showState && deployment ? (
        <p
          data-testid="vercel-deployment-state"
          data-state={deployment.readyState}
          className={cn("text-xs", stateFailed ? "text-danger" : "text-muted")}
        >
          {deployment.errorMessage
            ? `${deployment.readyState}: ${deployment.errorMessage}`
            : deployment.readyState}
        </p>
      ) : null}

      {artifacts.isSuccess && !hasFiles ? (
        <p className="text-xs text-muted">{t(I18nKey.VERCEL$NO_FILES)}</p>
      ) : null}

      {publish.isError ? (
        <p role="alert" className="text-sm text-danger">
          {vercelErrorMessage(publish.error, t)}
        </p>
      ) : null}
    </div>
  );
}
