import React from "react";
import { useTranslation } from "react-i18next";
import { FaTriangleExclamation } from "react-icons/fa6";
import { I18nKey } from "#/i18n/declaration";
import { statusToneBannerClassName } from "#/utils/status-tone-classes";
import { cn } from "#/utils/utils";
import { AddBackendModal } from "./add-backend-modal";
import { useBackendOfflineReason } from "./backend-offline-context";
import { ManageBackendsModal } from "./manage-backends-modal";

/**
 * Strip across the app shell after the user skipped the backend gate ("Skip
 * for now" on first-run onboarding or the recovery screen): says the app has
 * no working backend and offers the one action that fixes it. Adding or
 * reaching a backend makes the root gate drop the skip, which hides this.
 */
export function BackendOfflineBanner() {
  const { t } = useTranslation("openhands");
  const reason = useBackendOfflineReason();
  const [openModal, setOpenModal] = React.useState<"add" | "manage" | null>(
    null,
  );

  if (!reason) return null;

  const hasNoBackend = reason === "no-backend";
  const closeModal = () => setOpenModal(null);

  return (
    <>
      {/* The tone fill is translucent; the panel backdrop under it keeps the
          text readable over a wallpaper such as the PANUPHAN poster. */}
      <div data-nova-panel="true" className="w-full shrink-0 bg-canvas-base">
        <div
          data-testid="backend-offline-banner"
          role="status"
          className={cn(
            "flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-xs font-medium leading-5",
            statusToneBannerClassName.warning,
          )}
        >
          <span className="inline-flex items-center gap-2">
            <FaTriangleExclamation className="h-3 w-3 shrink-0" aria-hidden />
            {t(
              hasNoBackend
                ? I18nKey.BACKEND$OFFLINE_BANNER_NO_BACKEND
                : I18nKey.BACKEND$OFFLINE_BANNER_UNREACHABLE,
            )}
          </span>
          <button
            type="button"
            data-testid="backend-offline-banner-action"
            onClick={() => setOpenModal(hasNoBackend ? "add" : "manage")}
            className="cursor-pointer underline underline-offset-2 hover:opacity-80"
          >
            {t(hasNoBackend ? I18nKey.BACKEND$ADD : I18nKey.BACKEND$MANAGE)}
          </button>
        </div>
      </div>

      {openModal === "add" ? <AddBackendModal onClose={closeModal} /> : null}
      {openModal === "manage" ? (
        <ManageBackendsModal onClose={closeModal} />
      ) : null}
    </>
  );
}
