import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { useConversationStore } from "#/stores/conversation-store";
import { cn } from "#/utils/utils";

const STARTER_PROMPT_KEYS = [
  I18nKey.HOME$STARTER_PROMPT_WEB_PAGE,
  I18nKey.HOME$STARTER_PROMPT_TESTS,
  I18nKey.HOME$STARTER_PROMPT_EXPLAIN,
];

interface HomeStarterPromptsProps {
  disabled?: boolean;
}

/**
 * One-click starting points, rendered as suggestion chips under the composer:
 * an empty prompt is a dead end, and chips read as tappable suggestions
 * without competing with the launch controls below them.
 */
export function HomeStarterPrompts({
  disabled = false,
}: HomeStarterPromptsProps) {
  const { t } = useTranslation("openhands");

  return (
    <div
      data-testid="home-starter-prompts"
      aria-label={t(I18nKey.HOME$STARTER_PROMPTS_LABEL)}
      className="flex w-full flex-wrap items-center justify-center gap-2"
    >
      {STARTER_PROMPT_KEYS.map((key) => (
        <button
          key={key}
          type="button"
          disabled={disabled}
          onClick={() =>
            useConversationStore.getState().setMessageToSend(t(key), "home")
          }
          className={cn(
            "rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm leading-5 text-text-secondary transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-content",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          {t(key)}
        </button>
      ))}
    </div>
  );
}
