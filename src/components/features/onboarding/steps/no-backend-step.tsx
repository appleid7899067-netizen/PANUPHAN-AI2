import React from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle } from "lucide-react";
import { BrandButton } from "#/components/features/settings/brand-button";
import { I18nKey } from "#/i18n/declaration";

interface NoBackendStepProps {
  /** Returns the user to the backend slide so they can connect one. */
  onBackToBackend: () => void;
  /**
   * Prefix for this instance's test ids. The setup and hello slides both
   * render this step (all slides stay mounted in the rail), so each
   * instance needs its own ids to keep queries unambiguous.
   */
  testIdRoot?: string;
}

/**
 * Stand-in for the post-backend slides when no backend is connected yet.
 *
 * Agent selection is only local state at this point, and the LLM/ACP
 * setup forms persist to the agent server — without a backend they have
 * nowhere to save. Rendering the real forms here dead-ends: the LLM
 * step waits forever for a backend seed behind a skeleton with a
 * disabled Next, and the agent step either toasts a generic save error
 * or (for ACP agents) advances into that same dead end. This step says
 * so plainly and sends the user back to connect a backend; their agent
 * pick is kept in the modal's state and applies once they return.
 */
export function NoBackendStep({
  onBackToBackend,
  testIdRoot = "onboarding-no-backend",
}: NoBackendStepProps) {
  const { t } = useTranslation("openhands");

  return (
    <div data-testid={`${testIdRoot}-step`} className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h2 className="text-2xl font-medium text-contrast">
          {t(I18nKey.ONBOARDING$NO_BACKEND_TITLE)}
        </h2>
        <p className="text-sm text-muted">
          {t(I18nKey.ONBOARDING$NO_BACKEND_BODY)}
        </p>
      </header>

      <div
        role="alert"
        data-testid={`${testIdRoot}-notice`}
        className="flex items-start gap-3 rounded-xl border border-contrast/10 bg-contrast/5 px-4 py-3"
      >
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-text-tertiary" />
        <span className="text-sm text-text-tertiary">
          {t(I18nKey.BACKEND$NO_BACKEND_AVAILABLE)}
        </span>
      </div>

      <div className="sticky bottom-0 flex items-center justify-end gap-2 bg-base-secondary pt-4 pb-7">
        <BrandButton
          testId={`${testIdRoot}-back-to-backend`}
          type="button"
          variant="primary"
          onClick={onBackToBackend}
        >
          {t(I18nKey.BACKEND$ADD_TITLE)}
        </BrandButton>
      </div>
    </div>
  );
}
