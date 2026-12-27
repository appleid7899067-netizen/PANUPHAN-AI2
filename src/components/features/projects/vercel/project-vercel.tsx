import React from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConfirmationModal } from "#/components/shared/modals/confirmation-modal";
import { I18nKey } from "#/i18n/declaration";
import ProjectsService from "#/api/projects-service/projects-service.api";
import VercelService from "#/api/vercel-service/vercel-service.api";
import { useActiveBackend } from "#/contexts/active-backend-context";
import { projectsQueryRoot } from "#/hooks/query/use-projects";
import {
  useProjectVercelLink,
  useVercelAccount,
  vercelQueryRoot,
} from "#/hooks/query/use-vercel";
import { VERCEL_LINK_MEMORY_FILE } from "#/utils/vercel-project-link";
import { VercelConnectForm } from "./vercel-connect-form";
import { vercelErrorMessage } from "./vercel-error-message";
import { VercelMark } from "./vercel-mark";
import { VercelProjectPicker } from "./vercel-project-picker";
import { VercelPublishPanel } from "./vercel-publish-panel";

/**
 * The project's Vercel publishing, like v0: connect a Vercel account once,
 * link a Vercel project to this project, then publish its files and open the
 * live URL. The token lives in the agent-server's secrets as VERCEL_TOKEN.
 */
export function ProjectVercel({
  projectId,
  projectName,
}: {
  projectId: string;
  projectName: string;
}) {
  const { t } = useTranslation("openhands");
  const queryClient = useQueryClient();
  const { backend } = useActiveBackend();
  const account = useVercelAccount();
  const link = useProjectVercelLink(projectId);
  const [confirmingDisconnect, setConfirmingDisconnect] = React.useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: vercelQueryRoot(backend) });
    queryClient.invalidateQueries({ queryKey: projectsQueryRoot(backend) });
  };

  const connect = useMutation({
    mutationFn: async (token: string) => {
      // Only keep a token Vercel accepts.
      const verified = await VercelService.getAccount(token);
      await VercelService.saveToken(token);
      return verified;
    },
    meta: { disableToast: true },
    onSuccess: (verified) => {
      queryClient.setQueryData(
        [...vercelQueryRoot(backend), "account"],
        verified,
      );
      refresh();
    },
  });

  const disconnect = useMutation({
    mutationFn: () => VercelService.forgetToken(),
    meta: { disableToast: true },
    onSuccess: () => {
      queryClient.setQueryData([...vercelQueryRoot(backend), "account"], null);
      refresh();
    },
    onSettled: () => setConfirmingDisconnect(false),
  });

  const unlink = useMutation({
    mutationFn: () =>
      ProjectsService.deleteMemory(projectId, VERCEL_LINK_MEMORY_FILE),
    meta: { disableToast: true },
    onSuccess: refresh,
  });

  if (backend.kind !== "local") return null;

  const connectError = connect.isError
    ? vercelErrorMessage(connect.error, t)
    : account.isError
      ? vercelErrorMessage(account.error, t)
      : null;

  return (
    <section
      data-testid="project-vercel"
      aria-labelledby="project-vercel-title"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="project-vercel-title"
          className="flex items-center gap-2 text-base font-medium text-foreground"
        >
          <VercelMark />
          {t(I18nKey.VERCEL$TITLE)}
        </h2>
        {account.data ? (
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span data-testid="vercel-account">
              {t(I18nKey.VERCEL$CONNECTED_AS, {
                account: account.data.user.username,
              })}
            </span>
            <button
              type="button"
              data-testid="vercel-disconnect"
              className="text-link underline hover:no-underline"
              onClick={() => setConfirmingDisconnect(true)}
            >
              {t(I18nKey.BUTTON$DISCONNECT)}
            </button>
          </div>
        ) : null}
      </div>

      {account.isLoading ? (
        <p className="text-sm text-muted">{t(I18nKey.PROJECTS$LOADING)}</p>
      ) : null}

      {!account.isLoading && !account.data ? (
        <>
          <p className="text-sm text-muted">{t(I18nKey.VERCEL$DESCRIPTION)}</p>
          <VercelConnectForm
            isConnecting={connect.isPending}
            errorMessage={connectError}
            onConnect={(token) => connect.mutate(token)}
          />
        </>
      ) : null}

      {account.data ? (
        link.isLoading ? (
          <p className="text-sm text-muted">{t(I18nKey.PROJECTS$LOADING)}</p>
        ) : link.data ? (
          <VercelPublishPanel
            projectId={projectId}
            link={link.data}
            isUnlinking={unlink.isPending}
            onUnlink={() => unlink.mutate()}
          />
        ) : (
          <VercelProjectPicker
            projectId={projectId}
            projectName={projectName}
            account={account.data}
          />
        )
      ) : null}

      {link.isError || unlink.isError ? (
        <p role="alert" className="text-sm text-danger">
          {vercelErrorMessage(link.isError ? link.error : unlink.error, t)}
        </p>
      ) : null}

      {confirmingDisconnect ? (
        <ConfirmationModal
          text={t(I18nKey.VERCEL$DISCONNECT_CONFIRM)}
          confirmText={t(I18nKey.BUTTON$DISCONNECT)}
          isConfirming={disconnect.isPending}
          onCancel={() => setConfirmingDisconnect(false)}
          onConfirm={() => disconnect.mutate()}
        />
      ) : null}
    </section>
  );
}
