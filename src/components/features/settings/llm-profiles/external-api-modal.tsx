import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiKeyModalBase } from "#/components/features/settings/api-key-modal-base";
import { BrandButton } from "#/components/features/settings/brand-button";
import { SettingsInput } from "#/components/features/settings/settings-input";
import { LoadingSpinner } from "#/components/shared/loading-spinner";
import ProfilesService, {
  type SaveProfileRequest,
} from "#/api/profiles-service/profiles-service.api";
import { useLlmProfiles } from "#/hooks/query/use-llm-profiles";
import { useSaveLlmProfile } from "#/hooks/mutation/use-save-llm-profile";
import { LLM_AUTH_TYPE_API_KEY } from "#/constants/llm-subscription";
import { deriveProfileNameFromModel } from "#/utils/derive-profile-name";
import {
  CUSTOM_EXTERNAL_PROVIDER_ID,
  EXTERNAL_LLM_PRESETS,
  checkExternalBaseUrl,
  findExternalLlmPreset,
  toExternalModelId,
  uniqueProfileName,
  type ExternalBaseUrlProblem,
} from "#/utils/external-llm-provider";
import {
  displayErrorToast,
  displaySuccessToast,
} from "#/utils/custom-toast-handlers";
import { getApiErrorMessage } from "#/utils/api-error-message";
import { I18nKey } from "#/i18n/declaration";

interface ExternalApiModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called with the saved profile name so the picker can switch to it. */
  onCreated?: (profileName: string) => void;
}

/**
 * Quick-add flow for models that are not in the bundled provider catalog: an
 * external OpenAI-compatible endpoint, or another provider's API key. Saves a
 * regular LLM profile (inline `api_key` + `base_url`), so the result behaves
 * like any profile created from the LLM settings page.
 */
export function ExternalApiModal({
  isOpen,
  onClose,
  onCreated,
}: ExternalApiModalProps) {
  const { t } = useTranslation("openhands");
  const { data: profilesData } = useLlmProfiles({ enabled: isOpen });
  const saveProfile = useSaveLlmProfile();
  const firstFieldRef = useRef<HTMLSelectElement>(null);

  const [providerId, setProviderId] = useState<string>(
    CUSTOM_EXTERNAL_PROVIDER_ID,
  );
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [profileName, setProfileName] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The modal stays mounted between openings; start every open from a clean
  // form so a closed-and-reopened dialog never shows the last attempt.
  useEffect(() => {
    if (!isOpen) return;
    setProviderId(CUSTOM_EXTERNAL_PROVIDER_ID);
    setBaseUrl("");
    setModel("");
    setApiKey("");
    setProfileName("");
    setAttempted(false);
    setSubmitting(false);
    setError(null);
  }, [isOpen]);

  const existingNames = useMemo(
    () => new Set(profilesData?.profiles.map((profile) => profile.name) ?? []),
    [profilesData],
  );

  const preset = findExternalLlmPreset(providerId);
  const providerLabel =
    preset.id === CUSTOM_EXTERNAL_PROVIDER_ID
      ? t(I18nKey.EXTERNAL_API$PROVIDER_CUSTOM)
      : preset.label;

  const modelId = toExternalModelId(preset, model);
  const derivedName = deriveProfileNameFromModel(modelId || "profile");
  const trimmedName = profileName.trim();
  const typedNameTaken = trimmedName !== "" && existingNames.has(trimmedName);
  const savedName =
    trimmedName === ""
      ? uniqueProfileName(derivedName, existingNames)
      : trimmedName;

  const modelMissing = modelId === "";
  const keyMissing = !preset.keyOptional && apiKey.trim() === "";
  const baseUrlProblem: ExternalBaseUrlProblem | null = checkExternalBaseUrl(
    preset,
    baseUrl,
  );
  // "Required" only surfaces after a save attempt; a malformed or insecure URL
  // the user typed is flagged as soon as it stops being a valid endpoint.
  const baseUrlMessage =
    baseUrlProblem === "required"
      ? attempted
        ? t(I18nKey.EXTERNAL_API$BASE_URL_REQUIRED)
        : undefined
      : baseUrlProblem === "invalid"
        ? t(I18nKey.EXTERNAL_API$BASE_URL_INVALID)
        : baseUrlProblem === "insecure"
          ? t(I18nKey.EXTERNAL_API$BASE_URL_INSECURE)
          : undefined;

  const canSubmit =
    !submitting &&
    !modelMissing &&
    !keyMissing &&
    baseUrlProblem === null &&
    !typedNameTaken;

  const handleClose = () => {
    if (!submitting) onClose();
  };

  const handleSubmit = async () => {
    setAttempted(true);
    if (!canSubmit) return;

    const trimmedBaseUrl = baseUrl.trim();
    const trimmedKey = apiKey.trim();
    const llm: SaveProfileRequest["llm"] = {
      model: modelId,
      // Mirrors the LLM settings save: an API-key profile has no subscription
      // vendor and no provider-connection link when credentials are inline.
      auth_type: LLM_AUTH_TYPE_API_KEY,
      subscription_vendor: null,
      provider_connection_id: null,
      ...(trimmedKey ? { api_key: trimmedKey } : {}),
      ...(trimmedBaseUrl ? { base_url: trimmedBaseUrl } : {}),
    };

    setSubmitting(true);
    setError(null);
    try {
      // Pre-flight fires a minimal completion at the endpoint, which catches a
      // wrong URL or key before the profile is saved. Cloud has no such
      // endpoint (null = no verdict) and falls through to the save.
      const verdict = await ProfilesService.validateProfile(savedName, {
        llm,
        include_secrets: true,
      });
      if (verdict && !verdict.valid) {
        setError(
          verdict.error?.message ?? t(I18nKey.EXTERNAL_API$VALIDATION_FAILED),
        );
        setSubmitting(false);
        return;
      }

      await saveProfile.mutateAsync({
        name: savedName,
        request: { llm, include_secrets: true },
      });
      displaySuccessToast(
        t(I18nKey.SETTINGS$PROFILE_CREATED, { name: savedName }),
      );
      onCreated?.(savedName);
      onClose();
    } catch (submitError) {
      const message = getApiErrorMessage(
        submitError,
        t(I18nKey.EXTERNAL_API$VALIDATION_FAILED),
      );
      setError(message);
      displayErrorToast(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const footer = (
    <>
      <BrandButton
        type="button"
        variant="tertiary"
        onClick={handleClose}
        isDisabled={submitting}
      >
        {t(I18nKey.BUTTON$CANCEL)}
      </BrandButton>
      <BrandButton
        testId="external-api-submit"
        type="button"
        variant="primary"
        onClick={() => void handleSubmit()}
        isDisabled={submitting || (attempted && !canSubmit)}
        aria-busy={submitting}
      >
        {submitting ? (
          <LoadingSpinner size="small" />
        ) : (
          t(I18nKey.EXTERNAL_API$SUBMIT)
        )}
      </BrandButton>
    </>
  );

  const baseUrlPlaceholder =
    preset.defaultBaseUrl || "https://api.example.com/v1";

  return (
    <ApiKeyModalBase
      isOpen
      title={t(I18nKey.EXTERNAL_API$TITLE)}
      footer={footer}
      onClose={handleClose}
      initialFocusRef={firstFieldRef}
    >
      <div
        data-testid="external-api-modal"
        className="dialog-scroll-height flex flex-col gap-4 overflow-y-auto pr-1"
      >
        <p className="text-sm leading-5 text-muted">
          {t(I18nKey.EXTERNAL_API$DESCRIPTION)}
        </p>

        <label
          htmlFor="external-api-provider"
          className="flex flex-col gap-2 text-sm text-contrast"
        >
          {t(I18nKey.EXTERNAL_API$PROVIDER_LABEL)}
          <select
            ref={firstFieldRef}
            id="external-api-provider"
            data-testid="external-api-provider"
            className="rounded-md border border-border-input bg-canvas-background px-3 py-2 text-sm text-contrast"
            value={providerId}
            onChange={(event) => {
              setProviderId(event.target.value);
              setError(null);
            }}
            disabled={submitting}
          >
            {EXTERNAL_LLM_PRESETS.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.id === CUSTOM_EXTERNAL_PROVIDER_ID
                  ? t(I18nKey.EXTERNAL_API$PROVIDER_CUSTOM)
                  : candidate.label}
              </option>
            ))}
          </select>
        </label>

        <SettingsInput
          testId="external-api-base-url-input"
          label={t(I18nKey.SETTINGS$BASE_URL)}
          type="url"
          className="w-full"
          value={baseUrl}
          placeholder={baseUrlPlaceholder}
          onChange={(value) => {
            setBaseUrl(value);
            setError(null);
          }}
          showRequiredTag={preset.requiresBaseUrl}
          showOptionalTag={!preset.requiresBaseUrl}
          hint={
            preset.defaultBaseUrl
              ? t(I18nKey.EXTERNAL_API$BASE_URL_HINT, {
                  provider: providerLabel,
                  url: preset.defaultBaseUrl,
                })
              : undefined
          }
          error={baseUrlMessage}
          isDisabled={submitting}
        />

        <SettingsInput
          testId="external-api-model-input"
          label={t(I18nKey.EXTERNAL_API$MODEL_LABEL)}
          type="text"
          className="w-full"
          value={model}
          placeholder={preset.exampleModel}
          onChange={(value) => {
            setModel(value);
            setError(null);
          }}
          showRequiredTag
          error={
            attempted && modelMissing
              ? t(I18nKey.SETTINGS$MODEL_REQUIRED)
              : undefined
          }
          isDisabled={submitting}
        />

        <SettingsInput
          testId="external-api-key-input"
          label={t(I18nKey.SETTINGS_FORM$API_KEY)}
          type="password"
          className="w-full"
          value={apiKey}
          onChange={(value) => {
            setApiKey(value);
            setError(null);
          }}
          showRequiredTag={!preset.keyOptional}
          showOptionalTag={preset.keyOptional}
          hint={
            preset.keyOptional
              ? t(I18nKey.EXTERNAL_API$API_KEY_OPTIONAL_HINT)
              : undefined
          }
          error={
            attempted && keyMissing
              ? t(I18nKey.EXTERNAL_API$API_KEY_REQUIRED)
              : undefined
          }
          isDisabled={submitting}
        />

        <SettingsInput
          testId="external-api-profile-name-input"
          label={t(I18nKey.SETTINGS$PROFILE_NAME_LABEL)}
          type="text"
          className="w-full"
          value={profileName}
          placeholder={savedName}
          onChange={(value) => {
            setProfileName(value);
            setError(null);
          }}
          showOptionalTag
          error={
            typedNameTaken
              ? t(I18nKey.SETTINGS$LLM_PROFILE_NAME_TAKEN)
              : undefined
          }
          isDisabled={submitting}
        />

        {modelId && (
          <p
            data-testid="external-api-model-preview"
            className="min-w-0 truncate text-xs text-muted"
          >
            {t(I18nKey.EXTERNAL_API$MODEL_PREVIEW, { model: modelId })}
          </p>
        )}

        {error && (
          <p
            role="alert"
            data-testid="external-api-error"
            className="text-sm leading-5 text-danger"
          >
            {error}
          </p>
        )}
      </div>
    </ApiKeyModalBase>
  );
}
