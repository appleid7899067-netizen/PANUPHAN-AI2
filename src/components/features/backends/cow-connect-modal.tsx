import React from "react";
import { useTranslation } from "react-i18next";
import { Camera, Keyboard, QrCode } from "lucide-react";

import {
  INVALID_BACKEND_API_KEY_ERROR,
  cowBackendFromPayload,
  parseCowConnectionPayload,
  testCowEndpoint,
  type CowErrorCode,
  type CowPayload,
} from "#/api/backend-registry/cow-endpoint";
import {
  isQrScanSupported,
  readQrFromImageFile,
  readQrFromVideo,
  startQrCamera,
  stopQrCamera,
} from "#/utils/cow-qr";
import { BrandButton } from "#/components/features/settings/brand-button";
import { SettingsInput } from "#/components/features/settings/settings-input";
import { ModalBackdrop } from "#/components/shared/modals/modal-backdrop";
import { ModalCloseButton } from "#/components/shared/modals/modal-close-button";
import { useActiveBackendContext } from "#/contexts/active-backend-context";
import { I18nKey } from "#/i18n/declaration";
import { isCorsOrNetworkError } from "#/utils/user-facing-error";
import { modalTitleLgClassName } from "#/utils/modal-classes";
import { cn } from "#/utils/utils";

/**
 * The Cow connection channel: scan the QR code the Cow host shows, or type the
 * address it prints. Either way the result is one backend record registered
 * through the ordinary backend store, so a Cow connection behaves exactly like
 * any other remote agent server afterwards (health polling, switching, removal).
 */

const SCAN_POLL_MS = 350;
const PROBE_TIMEOUT_MS = 5000;

type Mode = "scan" | "manual";
type Status =
  | { kind: "idle" }
  | { kind: "scanning" }
  | { kind: "connecting" }
  | { kind: "error"; message: string };

interface CowConnectModalProps {
  onClose: () => void;
}

export function CowConnectModal({ onClose }: CowConnectModalProps) {
  const { t } = useTranslation("openhands");
  const { addBackend } = useActiveBackendContext();

  const canScan = React.useMemo(() => isQrScanSupported(), []);
  const [mode, setMode] = React.useState<Mode>(canScan ? "scan" : "manual");
  const [status, setStatus] = React.useState<Status>({ kind: "idle" });
  const [address, setAddress] = React.useState("");
  const [apiKey, setApiKey] = React.useState("");
  const [name, setName] = React.useState("");

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const pollRef = React.useRef<number | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const settledRef = React.useRef(false);

  const stopScanning = React.useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    stopQrCamera(videoRef.current, streamRef.current);
    streamRef.current = null;
  }, []);

  // Leaving the modal must release the camera: a held MediaStream keeps the
  // torch indicator lit and blocks other apps on Android.
  React.useEffect(() => stopScanning, [stopScanning]);

  const connect = React.useCallback(
    async (payload: CowPayload) => {
      if (settledRef.current) return;
      if (!payload.ok) {
        setStatus({
          kind: "error",
          message: cowErrorMessage(payload.error.code, t),
        });
        return;
      }

      settledRef.current = true;
      stopScanning();
      setStatus({ kind: "connecting" });
      const draft = cowBackendFromPayload(payload);
      // An explicit key typed over a QR-supplied one wins: the QR may carry a
      // short-lived pairing key while the user wants a saved long-lived one.
      const withKey = apiKey.trim()
        ? { ...draft, apiKey: apiKey.trim() }
        : draft;
      const named = name.trim() ? { ...withKey, name: name.trim() } : withKey;

      try {
        await testCowEndpoint(named, PROBE_TIMEOUT_MS);
        addBackend(named);
        onClose();
      } catch (error) {
        setStatus({ kind: "error", message: probeErrorMessage(error, t) });
        settledRef.current = false;
      }
    },
    [addBackend, apiKey, name, onClose, stopScanning, t],
  );

  const beginScanning = React.useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    setStatus({ kind: "scanning" });
    try {
      streamRef.current = await startQrCamera(video);
    } catch {
      // Permission denied or no camera: keep the user on the manual path,
      // which needs nothing from the device.
      setMode("manual");
      setStatus({ kind: "idle" });
      return;
    }
    pollRef.current = window.setInterval(async () => {
      try {
        const text = await readQrFromVideo(video);
        if (text) await connect(parseCowConnectionPayload(text));
      } catch {
        // A dropped frame is not a failure; the next tick retries.
      }
    }, SCAN_POLL_MS);
  }, [connect]);

  // Deliberately no auto-start: opening the lens is a hardware affordance the
  // user triggers, and stopping the scan must be as easy as starting it.
  React.useEffect(() => {
    if (mode !== "scan") stopScanning();
  }, [mode, stopScanning]);

  const onPickImage = React.useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      const input = event.target;
      input.value = "";
      if (!file) return;
      setStatus({ kind: "connecting" });
      try {
        const text = await readQrFromImageFile(file);
        if (!text) {
          setStatus({
            kind: "error",
            message: t(I18nKey.COW$SCAN_FAILED),
          });
          return;
        }
        await connect(parseCowConnectionPayload(text));
      } catch {
        setStatus({ kind: "error", message: t(I18nKey.COW$SCAN_FAILED) });
      }
    },
    [connect, t],
  );

  const onSubmitAddress = React.useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      // The parser already applies the default port and the http/https choice;
      // the name field here overrides whatever label the payload carried.
      void connect(parseCowConnectionPayload(address));
    },
    [address, connect],
  );

  const isBusy = status.kind === "connecting";

  return (
    <ModalBackdrop onClose={onClose} aria-label={t(I18nKey.COW$TITLE)}>
      {/* eslint-disable-next-line shadcn/no-arbitrary-values -- 85dvh modal height cap has no spacing-scale equivalent */}
      <div className="relative flex h-full w-full flex-col bg-base-secondary border border-border/50 rounded-xl overflow-hidden sm:h-auto sm:max-h-[85dvh] sm:w-140">
        <div className="flex items-center justify-between px-4 py-3 shrink-0">
          <h2 className={modalTitleLgClassName}>{t(I18nKey.COW$TITLE)}</h2>
          <ModalCloseButton onClose={onClose} testId="cow-connect-close" />
        </div>

        <p className="px-4 pb-3 text-sm text-tertiary shrink-0">
          {t(I18nKey.COW$SUBTITLE)}
        </p>

        {canScan ? (
          <div className="flex gap-1 px-4 pb-3 shrink-0" role="tablist">
            <ModeTab
              active={mode === "scan"}
              label={t(I18nKey.COW$SCAN_QR)}
              icon={<QrCode className="size-4" aria-hidden />}
              onClick={() => setMode("scan")}
              testId="cow-mode-scan"
            />
            <ModeTab
              active={mode === "manual"}
              label={t(I18nKey.COW$TYPE_ADDRESS)}
              icon={<Keyboard className="size-4" aria-hidden />}
              onClick={() => setMode("manual")}
              testId="cow-mode-manual"
            />
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-4 pb-4 flex flex-col gap-4">
          {mode === "scan" && canScan ? (
            <div className="flex flex-col gap-3">
              <div className="relative aspect-4/3 w-full overflow-hidden rounded-lg bg-base-secondary border border-border/40">
                <video
                  ref={videoRef}
                  className="size-full object-cover"
                  muted
                  playsInline
                  aria-label={t(I18nKey.COW$SCAN_POINT)}
                />
                {status.kind === "scanning" ? (
                  <div className="pointer-events-none absolute inset-0 flex items-end justify-center pb-3">
                    <span className="rounded bg-black/60 px-2 py-1 text-xs text-white">
                      {t(I18nKey.COW$SCANNING)}
                    </span>
                  </div>
                ) : null}
              </div>
              <p className="text-xs text-tertiary">
                {t(I18nKey.COW$SCAN_POINT)}
              </p>
              <div className="flex flex-wrap gap-2">
                {status.kind === "scanning" ? (
                  <BrandButton
                    type="button"
                    variant="secondary"
                    isDisabled={isBusy}
                    onClick={() => {
                      stopScanning();
                      setStatus({ kind: "idle" });
                    }}
                    testId="cow-stop-camera"
                    startContent={<Camera className="size-4" aria-hidden />}
                  >
                    {t(I18nKey.COW$SCAN_STOP)}
                  </BrandButton>
                ) : (
                  <BrandButton
                    type="button"
                    variant="secondary"
                    isDisabled={isBusy}
                    onClick={() => void beginScanning()}
                    testId="cow-start-camera"
                    startContent={<Camera className="size-4" aria-hidden />}
                  >
                    {t(I18nKey.COW$SCAN_START)}
                  </BrandButton>
                )}
                <BrandButton
                  type="button"
                  variant="tertiary"
                  isDisabled={isBusy}
                  onClick={() => fileRef.current?.click()}
                  testId="cow-pick-image"
                >
                  {t(I18nKey.COW$CHOOSE_IMAGE)}
                </BrandButton>
                <BrandButton
                  type="button"
                  variant="tertiary"
                  isDisabled={isBusy}
                  onClick={() => {
                    stopScanning();
                    setMode("manual");
                  }}
                  testId="cow-scan-fallback"
                >
                  {t(I18nKey.COW$TYPE_ADDRESS)}
                </BrandButton>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="cow-image-input"
                onChange={onPickImage}
              />
            </div>
          ) : (
            <form
              className="flex flex-col gap-4"
              onSubmit={onSubmitAddress}
              data-testid="cow-address-form"
            >
              <SettingsInput
                testId="cow-address"
                name="cow-address"
                type="text"
                label={t(I18nKey.COW$HOST_LABEL)}
                placeholder={t(I18nKey.COW$HOST_PLACEHOLDER)}
                value={address}
                onChange={setAddress}
                hint={t(I18nKey.COW$HOST_HELPER)}
                isDisabled={isBusy}
              />
              <SettingsInput
                testId="cow-api-key"
                name="cow-api-key"
                type="password"
                label={t(I18nKey.COW$API_KEY_LABEL)}
                value={apiKey}
                onChange={setApiKey}
                hint={t(I18nKey.COW$API_KEY_HELPER)}
                showOptionalTag
                isDisabled={isBusy}
              />
              <SettingsInput
                testId="cow-name"
                name="cow-name"
                type="text"
                label={t(I18nKey.COW$NAME_LABEL)}
                value={name}
                onChange={setName}
                showOptionalTag
                isDisabled={isBusy}
              />
              {!canScan ? (
                <p className="text-xs text-tertiary">
                  {t(I18nKey.COW$SCAN_NONE)}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <BrandButton
                  type="button"
                  variant="tertiary"
                  isDisabled={isBusy}
                  onClick={onClose}
                  testId="cow-cancel"
                >
                  {t(I18nKey.BUTTON$CANCEL)}
                </BrandButton>
                <BrandButton
                  type="submit"
                  variant="primary"
                  isDisabled={isBusy || !address.trim()}
                  testId="cow-connect"
                  startContent={
                    isBusy ? (
                      <span
                        aria-hidden
                        className="size-4 rounded-full border-2 border-transparent border-t-current animate-spin"
                      />
                    ) : undefined
                  }
                >
                  {isBusy ? t(I18nKey.COW$CONNECTING) : t(I18nKey.COW$CONNECT)}
                </BrandButton>
              </div>
            </form>
          )}

          {status.kind === "connecting" && mode === "scan" ? (
            <p className="text-xs text-tertiary">{t(I18nKey.COW$CONNECTING)}</p>
          ) : null}

          {status.kind === "error" ? (
            <p
              role="alert"
              data-testid="cow-error"
              className="rounded-md border border-danger/40 bg-danger-soft/20 px-3 py-2 text-sm text-danger"
            >
              {status.message}
            </p>
          ) : null}
        </div>
      </div>
    </ModalBackdrop>
  );
}

function ModeTab({
  active,
  label,
  icon,
  onClick,
  testId,
}: {
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
        active
          ? "bg-primary/10 text-primary"
          : "text-tertiary hover:bg-interactive-hover",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

/** Map a parse failure to the wording that tells the user what to fix. */
function cowErrorMessage(
  code: CowErrorCode,
  t: (key: string) => string,
): string {
  if (code === "insecure-remote") return t(I18nKey.COW$ERR_INSECURE);
  return t(I18nKey.COW$ERR_HOST);
}

/**
 * Map a probe failure to user wording. The sentinels come from the shared
 * agent-server validation, so Cow errors read the same as manual-backend
 * errors instead of inventing a third vocabulary.
 */
function probeErrorMessage(error: unknown, t: (key: string) => string): string {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (
    message === INVALID_BACKEND_API_KEY_ERROR ||
    message === "API key required"
  ) {
    return t(I18nKey.COW$ERR_KEY);
  }
  if (
    error instanceof Error &&
    (error as { code?: string }).code === "AGENT_SERVER_UNSUPPORTED_VERSION"
  ) {
    return t(I18nKey.COW$ERR_OLD_SERVER);
  }
  if (
    error instanceof Error &&
    "code" in error &&
    (error as { code?: string }).code === "AGENT_SERVER_UNKNOWN_VERSION"
  ) {
    return t(I18nKey.COW$ERR_OLD_SERVER);
  }
  return `${t(I18nKey.COW$FAILED)}${isCorsOrNetworkError(error) ? `: ${t(I18nKey.COW$ERR_UNREACHABLE)}` : ` (${message})`}`;
}
