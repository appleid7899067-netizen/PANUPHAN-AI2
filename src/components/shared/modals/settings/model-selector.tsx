import { ComboBox, Header, Input, ListBox, Spinner } from "@heroui/react";
import React, { useContext } from "react";
import { ComboBoxStateContext } from "react-aria-components";
import { ChevronLeft, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { mapProvider } from "#/utils/map-provider";
import { extractModelAndProvider } from "#/utils/extract-model-and-provider";
import { cn } from "#/utils/utils";
import { statusToneBadgeClassName } from "#/utils/status-tone-classes";
import { formControlSettingsFieldClassName } from "#/utils/form-control-classes";
import { heroUiAutocompleteSelectorButtonClassName } from "#/ui/combobox-caret";
import { HelpLink } from "#/ui/help-link";
import { PRODUCT_URL } from "#/utils/constants";
import { useSearchProviders } from "#/hooks/query/use-search-providers";
import { useProviderModels } from "#/hooks/query/use-provider-models";
import { useLiveEndpointModels } from "#/hooks/query/use-live-endpoint-models";
import { filterItemsByQuery, providerInitials } from "#/utils/model-picker";
import { FREE_MODEL_BADGE_LABEL } from "#/utils/format-model-name";
import { FreeOpenHandsModelsNote } from "#/components/shared/free-models-note";
import type { LLMProvider } from "#/api/config-service/config-service.types";

// Sorts by the label the picker shows, keeping the managed OpenHands provider
// first as the backend does.
const compareProviderLabels = (a: LLMProvider, b: LLMProvider) =>
  Number(b.name === "openhands") - Number(a.name === "openhands") ||
  mapProvider(a.name).localeCompare(mapProvider(b.name), undefined, {
    sensitivity: "base",
  });

const freeModelBadgeClassName = cn(
  "shrink-0 rounded-full border border-warning/40 px-1.5 py-0.5 text-3xs leading-none dark:bg-warning/10 dark:text-warning",
  statusToneBadgeClassName.warning,
);

const defaultModelBadgeClassName =
  "shrink-0 rounded-full border border-border px-1.5 py-0.5 text-3xs leading-none text-text-secondary";

// The providers most people pick, kept at the top of the list so the long tail
// of supported providers does not bury them.
const RECOMMENDED_PROVIDER_NAMES = [
  "openhands",
  "anthropic",
  "openai",
  "gemini",
  "deepseek",
  "xai",
  "groq",
  "openrouter",
];

const comboBoxPopoverClassName =
  "flex flex-col rounded-xl border border-border p-0";
const comboBoxListBoxClassName =
  "settings-combobox-list-height overflow-y-auto overscroll-contain";

const CUSTOM_MODEL_ITEM_ID = "__custom__";
const EMPTY_RESULTS_ITEM_ID = "__empty__";

const stopWheelPropagation: React.WheelEventHandler<HTMLElement> = (event) => {
  event.stopPropagation();
};

interface ModelSelectorProps {
  isDisabled?: boolean;
  currentModel?: string;
  onChange?: (provider: string | null, model: string | null) => void;
  onDefaultValuesChanged?: (
    provider: string | null,
    model: string | null,
  ) => void;
  wrapperClassName?: string;
  labelClassName?: string;
  /** When both apiKey and baseUrl are set, models are listed live from the endpoint. */
  apiKey?: string;
  baseUrl?: string;
}

function OpenOnClickInput({ testId, name }: { testId: string; name: string }) {
  const state = useContext(ComboBoxStateContext);
  return (
    <Input
      data-testid={testId}
      name={name}
      className="border-0 bg-transparent shadow-none outline-none focus:ring-0 focus-visible:ring-0 data-[focused=true]:ring-0"
      onClick={() => {
        if (state && !state.isOpen) state.open(null, "manual");
      }}
    />
  );
}

/**
 * Arena-style model picker: one field opens a searchable panel that drills
 * from provider (grouped Recommended / All / Others) into that provider's
 * models (Verified / Others, or the live endpoint list), with provider
 * avatar chips, Free/Default badges, and a "use custom model" row for
 * typed ids that are not in the catalog. Selection semantics match the
 * previous two-ComboBox implementation: picking a provider reports
 * `onChange(provider, null)` and picking a model reports
 * `onChange(provider, model)`.
 *
 * Hidden inputs keep the `llm-provider-input` / `llm-model-input` form
 * field names (and display values) alive for FormData-based settings
 * flows.
 */
export function ModelSelector({
  isDisabled,
  currentModel,
  onChange,
  onDefaultValuesChanged,
  wrapperClassName,
  labelClassName,
  apiKey,
  baseUrl,
}: ModelSelectorProps) {
  const [selectedProvider, setSelectedProvider] = React.useState<string | null>(
    null,
  );
  const [selectedModel, setSelectedModel] = React.useState<string | null>(null);
  const [step, setStep] = React.useState<"provider" | "model">("provider");
  const [isOpen, setIsOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  // Set when a provider pick must keep the panel open (drill into its
  // models) even though ComboBox tries to close on selection.
  const keepOpenRef = React.useRef(false);
  // Set by the back button: swapping the step makes RAC close+reopen the
  // panel, and the reopen must keep the step the user navigated to
  // instead of re-deriving it from the current selection.
  const preserveStepOnOpenRef = React.useRef(false);

  const { data: providers = [] } = useSearchProviders();
  const {
    data: catalogModels = [],
    isLoading: isLoadingCatalog,
    error: catalogError,
  } = useProviderModels(selectedProvider);

  const {
    data: liveModels = [],
    isLoading: isLoadingLive,
    isFetching: isFetchingLive,
    error: liveError,
    isSuccess: liveSuccess,
  } = useLiveEndpointModels({
    apiKey,
    baseUrl,
    providerHint: selectedProvider,
  });

  // Prefer live endpoint models when a custom base URL + key are present and
  // the listing succeeded; otherwise fall back to the catalog list.
  const useLiveList =
    Boolean(baseUrl?.trim()) && liveSuccess && liveModels.length >= 0;
  const providerModels = useLiveList ? liveModels : catalogModels;
  const isLoadingModels = useLiveList
    ? isLoadingLive || isFetchingLive
    : isLoadingCatalog;
  const modelsError = useLiveList ? liveError : catalogError;

  const verifiedProviders = React.useMemo(
    () => providers.filter((p) => p.verified).sort(compareProviderLabels),
    [providers],
  );
  const unverifiedProviders = React.useMemo(
    () => providers.filter((p) => !p.verified).sort(compareProviderLabels),
    [providers],
  );

  const recommendedProviders = React.useMemo(
    () =>
      RECOMMENDED_PROVIDER_NAMES.flatMap((name) => {
        const provider = verifiedProviders.find(
          (p) => p.name.toLowerCase() === name,
        );
        return provider ? [provider] : [];
      }),
    [verifiedProviders],
  );
  const remainingProviders = React.useMemo(
    () =>
      verifiedProviders.filter(
        (p) => !RECOMMENDED_PROVIDER_NAMES.includes(p.name.toLowerCase()),
      ),
    [verifiedProviders],
  );

  const verifiedModels = React.useMemo(
    () => providerModels.filter((m) => m.verified),
    [providerModels],
  );
  const unverifiedModels = React.useMemo(
    () => providerModels.filter((m) => !m.verified),
    [providerModels],
  );

  // DB-driven set of free model names for the selected provider. Mirrors the
  // `verified` flag: the frontend no longer hardcodes which models are free.
  const freeModelNames = React.useMemo(
    () => providerModels.filter((m) => m.free).map((m) => m.name),
    [providerModels],
  );
  const freeModelNameSet = React.useMemo(
    () => new Set(freeModelNames),
    [freeModelNames],
  );

  // What the closed field shows: the bare model name, else the provider's
  // display label, else nothing (the search box takes over while open).
  const displayText =
    selectedModel ?? (selectedProvider ? mapProvider(selectedProvider) : "");

  const isSelectedModelFree = Boolean(
    selectedModel && freeModelNameSet.has(selectedModel),
  );

  React.useEffect(() => {
    if (currentModel) {
      const { provider, model } = extractModelAndProvider(currentModel);

      setSelectedProvider(provider || null);
      setSelectedModel(model);
      setQuery(model ?? (provider ? mapProvider(provider) : ""));
      onDefaultValuesChanged?.(provider || null, model);
    }
  }, [currentModel]);

  const handleChangeProvider = (provider: string) => {
    setSelectedProvider(provider);
    setSelectedModel(null);
    setStep("model");
    setQuery("");
    keepOpenRef.current = true;
    onChange?.(provider, null);
  };

  const handleChangeModel = (model: string) => {
    setSelectedModel(model);
    setQuery(model);
    setIsOpen(false);
    onChange?.(selectedProvider, model);
  };

  const clear = () => {
    setSelectedProvider(null);
    setSelectedModel(null);
    setQuery("");
    setStep("provider");
  };

  const handleOpenChange = (open: boolean) => {
    if (!open && keepOpenRef.current) {
      keepOpenRef.current = false;
      setIsOpen(true);
      return;
    }
    setIsOpen(open);
    if (open) {
      if (preserveStepOnOpenRef.current) {
        preserveStepOnOpenRef.current = false;
        setQuery("");
        return;
      }
      setStep(selectedProvider ? "model" : "provider");
      setQuery("");
    } else {
      setQuery(displayText);
    }
  };

  const handleSelectionChange = (key: React.Key | null) => {
    const id = key?.toString();
    if (!id) return;
    if (id === CUSTOM_MODEL_ITEM_ID) {
      const custom = query.trim();
      if (custom) handleChangeModel(custom);
      return;
    }
    // RAC echoes selections back through onSelectionChange when the
    // panel closes without a pick (blur/Escape commit) and when a step
    // change swaps the selectedKey. Ignore echoes of the current
    // selection and keys that do not belong to the active step so they
    // cannot clear or re-report the existing selection; real picks
    // (click / Enter on an item of the active step) still go through.
    const currentSelectionKey =
      step === "provider" ? selectedProvider : selectedModel;
    if (id === currentSelectionKey) return;
    if (step === "provider") {
      if (!providers.some((provider) => provider.name === id)) return;
      handleChangeProvider(id);
    } else {
      if (!providerModels.some((model) => model.name === id)) return;
      handleChangeModel(id);
    }
  };

  const { t } = useTranslation("openhands");

  const trimmedQuery = query.trim();
  const hasExactModelMatch =
    trimmedQuery.length > 0 &&
    providerModels.some(
      (m) => m.name.toLowerCase() === trimmedQuery.toLowerCase(),
    );
  const showCustomModelRow =
    step === "model" && trimmedQuery.length > 0 && !hasExactModelMatch;

  const hasVisibleProviders =
    filterItemsByQuery(verifiedProviders, query, (p) => [
      p.name,
      mapProvider(p.name),
    ]).length > 0 ||
    filterItemsByQuery(unverifiedProviders, query, (p) => [
      p.name,
      mapProvider(p.name),
    ]).length > 0;
  const hasVisibleModels =
    filterItemsByQuery(providerModels, query, (m) => [m.name]).length > 0;

  const renderProviderItem = (provider: LLMProvider) => (
    <ListBox.Item
      data-testid={`provider-item-${provider.name}`}
      id={provider.name}
      key={provider.name}
      textValue={mapProvider(provider.name)}
      className="data-[selected=true]:bg-interactive-hover"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-md border border-border text-3xs font-semibold text-text-secondary"
          aria-hidden
        >
          {providerInitials(mapProvider(provider.name))}
        </span>
        <span className="flex-1 truncate">{mapProvider(provider.name)}</span>
      </span>
    </ListBox.Item>
  );

  const renderModelItem = (model: (typeof providerModels)[number]) => (
    <ListBox.Item
      data-testid={`model-item-${model.name}`}
      key={model.name}
      id={model.name}
      textValue={model.name}
      className="data-[selected=true]:bg-interactive-hover"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{model.name}</span>
        {model.free ? (
          <span className={freeModelBadgeClassName}>
            {FREE_MODEL_BADGE_LABEL}
          </span>
        ) : null}
        {model.default ? (
          <span className={defaultModelBadgeClassName}>
            {t(I18nKey.MODEL_PICKER$DEFAULT)}
          </span>
        ) : null}
      </span>
    </ListBox.Item>
  );

  const showEmptyState =
    step === "provider"
      ? !hasVisibleProviders &&
        verifiedProviders.length + unverifiedProviders.length > 0
      : !hasVisibleModels && !isLoadingModels && providerModels.length > 0;

  // HeroUI's ComboBox types omit isOpen even though the runtime forwards
  // it to the underlying primitive; spread it from a typed variable so the
  // controlled open state still typechecks.
  const controlledOpenProps: { isOpen?: boolean } = { isOpen };

  return (
    <div
      className={cn("flex w-full min-w-0 flex-col gap-2.5", wrapperClassName)}
    >
      <fieldset className="flex w-full flex-col gap-2.5">
        <label className={cn("text-sm", labelClassName)}>
          {t(I18nKey.LLM$MODEL)}
        </label>
        <div className="relative">
          <ComboBox
            menuTrigger="focus"
            allowsEmptyCollection
            isRequired
            aria-label={t(I18nKey.LLM$MODEL)}
            {...controlledOpenProps}
            onOpenChange={handleOpenChange}
            inputValue={query}
            onInputChange={(value) => {
              setQuery(value);
              if (!value && step === "provider") clear();
            }}
            onSelectionChange={handleSelectionChange}
            isDisabled={isDisabled}
            selectedKey={step === "provider" ? selectedProvider : selectedModel}
          >
            <ComboBox.InputGroup
              className={cn(
                formControlSettingsFieldClassName,
                "focus-within:border-contrast/40 dark:focus-within:border-contrast/40 focus-within:ring-1 focus-within:ring-contrast/20",
              )}
            >
              <OpenOnClickInput
                testId="llm-model-input"
                name="llm-model-input"
              />
              {isSelectedModelFree && selectedModel ? (
                <span
                  data-testid="selected-free-model-badge"
                  className={cn(
                    freeModelBadgeClassName,
                    "pointer-events-none absolute right-10 top-1/2 z-10 -translate-y-1/2",
                  )}
                >
                  {FREE_MODEL_BADGE_LABEL}
                </span>
              ) : null}
              {isLoadingModels ? (
                <Spinner
                  size="sm"
                  className="mr-2"
                  aria-label={t(I18nKey.HOME$LOADING)}
                />
              ) : null}
              <ComboBox.Trigger
                className={heroUiAutocompleteSelectorButtonClassName}
              />
            </ComboBox.InputGroup>
            <ComboBox.Popover
              className={comboBoxPopoverClassName}
              onWheel={stopWheelPropagation}
            >
              {step === "model" && (
                <button
                  type="button"
                  data-testid="model-picker-back"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    preserveStepOnOpenRef.current = true;
                    setStep("provider");
                    setQuery("");
                  }}
                  className="flex shrink-0 items-center gap-1 px-3.5 py-2 text-left text-sm text-text-secondary hover:bg-interactive-hover hover:text-foreground"
                >
                  <ChevronLeft className="size-4 shrink-0" aria-hidden />
                  <span className="font-medium">
                    {selectedProvider
                      ? mapProvider(selectedProvider)
                      : t(I18nKey.MODEL_SELECTOR$ALL_PROVIDERS)}
                  </span>
                </button>
              )}
              <ListBox className={comboBoxListBoxClassName}>
                {step === "provider" ? (
                  <>
                    <ListBox.Section>
                      <Header className="text-muted">
                        {t(I18nKey.MODEL_SELECTOR$RECOMMENDED)}
                      </Header>
                      {recommendedProviders.map(renderProviderItem)}
                    </ListBox.Section>
                    {remainingProviders.length > 0 ? (
                      <ListBox.Section>
                        <Header className="text-muted">
                          {t(I18nKey.MODEL_SELECTOR$ALL_PROVIDERS)}
                        </Header>
                        {remainingProviders.map(renderProviderItem)}
                      </ListBox.Section>
                    ) : null}
                    {unverifiedProviders.length > 0 ? (
                      <ListBox.Section>
                        <Header className="text-muted">
                          {t(I18nKey.MODEL_SELECTOR$OTHERS)}
                        </Header>
                        {unverifiedProviders.map(renderProviderItem)}
                      </ListBox.Section>
                    ) : null}
                  </>
                ) : (
                  <>
                    <ListBox.Section>
                      <Header className="text-muted">
                        {useLiveList
                          ? `${t(I18nKey.MODEL_SELECTOR$FROM_ENDPOINT)} (${providerModels.length})`
                          : t(I18nKey.MODEL_SELECTOR$VERIFIED)}
                      </Header>
                      {verifiedModels.map(renderModelItem)}
                    </ListBox.Section>
                    {unverifiedModels.length > 0 ? (
                      <ListBox.Section>
                        <Header className="text-muted">
                          {t(I18nKey.MODEL_SELECTOR$OTHERS)}
                        </Header>
                        {unverifiedModels.map(renderModelItem)}
                      </ListBox.Section>
                    ) : null}
                    {showCustomModelRow ? (
                      <ListBox.Item
                        id={CUSTOM_MODEL_ITEM_ID}
                        textValue={trimmedQuery}
                        data-testid="model-picker-custom-option"
                        className="data-[selected=true]:bg-interactive-hover"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Plus className="size-3.5 shrink-0" aria-hidden />
                          <span className="truncate">
                            {t(I18nKey.MODEL_PICKER$USE_CUSTOM_MODEL, {
                              name: trimmedQuery,
                            })}
                          </span>
                        </span>
                      </ListBox.Item>
                    ) : null}
                  </>
                )}
                {showEmptyState ? (
                  <ListBox.Item
                    id={EMPTY_RESULTS_ITEM_ID}
                    textValue={
                      trimmedQuery || t(I18nKey.MODEL_PICKER$NO_RESULTS)
                    }
                    isDisabled
                  >
                    <span className="text-muted">
                      {t(I18nKey.MODEL_PICKER$NO_RESULTS)}
                    </span>
                  </ListBox.Item>
                ) : null}
              </ListBox>
            </ComboBox.Popover>
          </ComboBox>
          {/* FormData contract: the settings flows read the provider/model
              display values from these named fields. */}
          <input
            type="hidden"
            name="llm-provider-input"
            data-testid="llm-provider-input"
            value={selectedProvider ? mapProvider(selectedProvider) : ""}
            readOnly
          />
        </div>
        {modelsError && (
          <p data-testid="models-error" className="text-danger text-xs">
            {useLiveList
              ? String(
                  modelsError instanceof Error
                    ? modelsError.message
                    : modelsError,
                )
              : t(I18nKey.CONFIGURATION$ERROR_FETCH_MODELS)}
          </p>
        )}
        {selectedProvider === "openhands" && (
          <HelpLink
            testId="openhands-account-help"
            text={t(I18nKey.SETTINGS$NEED_OPENHANDS_ACCOUNT)}
            linkText={t(I18nKey.SETTINGS$CLICK_HERE)}
            href={PRODUCT_URL.PRODUCTION}
            size="settings"
            linkColor="white"
          />
        )}
        {selectedProvider === "openhands" && freeModelNames.length > 0 ? (
          <FreeOpenHandsModelsNote
            modelIds={freeModelNames.map(
              (name) => `${selectedProvider}/${name}`,
            )}
          />
        ) : null}
      </fieldset>
    </div>
  );
}
