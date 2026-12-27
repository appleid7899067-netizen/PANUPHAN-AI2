import { useTranslation } from "react-i18next";
import NovaMark from "#/assets/branding/nova-mark.svg?react";
import { MAIN_BOT } from "#/constants/bot";
import { Typography } from "#/ui/typography";
import { I18nKey } from "#/i18n/declaration";

export function HomeHeaderTitle() {
  const { t } = useTranslation("openhands");

  return (
    <div className="flex w-full flex-col items-center gap-3 py-2">
      <div
        data-testid="home-bot-identity"
        className="flex items-center gap-2 text-content"
      >
        <NovaMark width={28} height={28} aria-hidden className="shrink-0" />
        <span className="text-base font-semibold tracking-tight">
          {MAIN_BOT.name}
        </span>
      </div>
      <Typography.H1 className="w-full text-center leading-tight tracking-tight">
        {t(I18nKey.HOME$WHAT_TO_WORK_ON)}
      </Typography.H1>
      <p
        data-testid="home-bot-greeting"
        className="max-w-lg text-balance text-center text-sm leading-relaxed text-text-dim"
      >
        {t(I18nKey.BOT$PANU_AI_GREETING)}
      </p>
      <p data-testid="home-header-subtitle" className="sr-only">
        {t(I18nKey.HOME$ENGINEERING_TASKS_SUBHEADER)}
      </p>
    </div>
  );
}
