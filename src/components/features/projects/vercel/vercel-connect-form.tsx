import React from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink } from "lucide-react";
import { BrandButton } from "#/components/features/settings/brand-button";
import { I18nKey } from "#/i18n/declaration";
import { formControlFieldClassName } from "#/utils/form-control-classes";
import { cn } from "#/utils/utils";

const TOKEN_PAGE = "https://vercel.com/account/tokens";

interface VercelConnectFormProps {
  isConnecting: boolean;
  errorMessage: string | null;
  onConnect: (token: string) => void;
}

/** Paste a Vercel access token to connect the account on this server. */
export function VercelConnectForm({
  isConnecting,
  errorMessage,
  onConnect,
}: VercelConnectFormProps) {
  const { t } = useTranslation("openhands");
  const [token, setToken] = React.useState("");
  const trimmed = token.trim();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!trimmed || isConnecting) return;
    onConnect(trimmed);
  };

  return (
    <form
      data-testid="vercel-connect-form"
      className="flex flex-col gap-2 rounded-lg border border-control bg-base-secondary px-4 py-3"
      onSubmit={submit}
    >
      <label
        htmlFor="vercel-token"
        className="text-sm font-medium text-foreground"
      >
        {t(I18nKey.VERCEL$TOKEN_LABEL)}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="vercel-token"
          data-testid="vercel-token-input"
          type="password"
          autoComplete="off"
          spellCheck={false}
          className={cn(formControlFieldClassName, "max-w-96 flex-1")}
          value={token}
          disabled={isConnecting}
          onChange={(event) => setToken(event.target.value)}
        />
        <BrandButton
          testId="vercel-connect"
          type="submit"
          variant="primary"
          isDisabled={!trimmed || isConnecting}
          aria-busy={isConnecting}
        >
          {t(I18nKey.VERCEL$CONNECT)}
        </BrandButton>
      </div>
      <p className="text-xs text-muted">
        {t(I18nKey.VERCEL$TOKEN_HELP)}{" "}
        <a
          href={TOKEN_PAGE}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-link underline"
        >
          {t(I18nKey.VERCEL$TOKEN_PAGE)}
          <ExternalLink width={12} height={12} aria-hidden />
        </a>
      </p>
      {errorMessage ? (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}
