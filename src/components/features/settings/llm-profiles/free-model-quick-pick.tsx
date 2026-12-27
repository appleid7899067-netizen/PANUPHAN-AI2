import React from "react";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { useProviderModels } from "#/hooks/query/use-provider-models";
import { cn } from "#/utils/utils";

interface FreeModelQuickPickProps {
  currentModel?: string;
  isDisabled?: boolean;
  onSelect: (model: string) => void;
}

const OPENHANDS_PROVIDER = "openhands";

// Local agent-servers carry no free/default metadata (see ConfigService), so
// fall back to the models PANUPHAN AI ships as free defaults when the backend reports
// none. Order matters: the first entry is the default pick.
const FALLBACK_FREE_MODEL_IDS = [
  "openhands/glm-5.2",
  "openhands/deepseek-v4-flash",
  "openhands/qwen3-coder",
];

/**
 * One-tap access to the provider-managed free models. Picking one is enough to
 * start a conversation — there is no API key to paste.
 */
export function FreeModelQuickPick({
  currentModel,
  isDisabled,
  onSelect,
}: FreeModelQuickPickProps) {
  const { t } = useTranslation("openhands");
  const { data: models = [] } = useProviderModels(OPENHANDS_PROVIDER);

  const freeModels = React.useMemo(() => {
    // `default` is a recommendation flag, not a price one: a default model can
    // still require a key, so only `free` may surface here.
    const reported = models.filter((model) => model.free);
    if (reported.length > 0) {
      const sorted = [...reported].sort((a, b) => a.name.localeCompare(b.name));
      const preferred = sorted.find((model) => model.default) ?? sorted[0];
      return [preferred, ...sorted.filter((model) => model !== preferred)];
    }

    return FALLBACK_FREE_MODEL_IDS.flatMap((id) => {
      const match = models.find(
        (model) => `${OPENHANDS_PROVIDER}/${model.name}` === id,
      );
      return match ? [match] : [];
    });
  }, [models]);

  if (freeModels.length === 0) return null;

  return (
    <div className="flex flex-col gap-2" data-testid="free-model-quick-pick">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs-plus font-medium text-text-secondary">
          {t(I18nKey.SETTINGS$LLM_FREE_QUICK_PICK_LABEL)}
        </span>
        <span className="text-xs text-muted">
          {t(I18nKey.SETTINGS$LLM_FREE_QUICK_PICK_HINT)}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        {freeModels.map((model) => {
          const id = `${OPENHANDS_PROVIDER}/${model.name}`;
          const isActive = currentModel === id;
          return (
            <button
              key={id}
              type="button"
              disabled={isDisabled}
              aria-pressed={isActive}
              data-testid={`free-model-chip-${model.name}`}
              onClick={() => onSelect(id)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs transition-colors",
                isActive
                  ? "border-transparent bg-contrast text-contrast-foreground"
                  : "border-border text-text-secondary hover:border-foreground/30 hover:text-contrast",
                isDisabled && "cursor-not-allowed opacity-50",
              )}
            >
              {model.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
