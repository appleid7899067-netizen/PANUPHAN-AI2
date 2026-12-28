import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";

interface SkipButtonProps {
  onClick: () => void;
  testId: string;
  className?: string;
}

/**
 * "Skip for now" pill for screens that would otherwise stand between the user
 * and the app (first-run onboarding, backend recovery). Callers place it in
 * the card's top corner but render it after the content, so the dialog's
 * first focus and Tab order still start on the screen's own controls.
 */
export function SkipButton({ onClick, testId, className }: SkipButtonProps) {
  const { t } = useTranslation("openhands");

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-contrast/15 bg-contrast/5 py-1.5 pl-3 pr-2 text-xs font-medium text-contrast transition-colors hover:bg-contrast/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
        className,
      )}
    >
      {t(I18nKey.ONBOARDING$SKIP)}
      <ChevronRight className="size-3.5" aria-hidden />
    </button>
  );
}
