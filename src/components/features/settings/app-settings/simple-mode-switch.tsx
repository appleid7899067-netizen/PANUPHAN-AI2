import { useTranslation } from "react-i18next";
import { SettingsSwitch } from "#/components/features/settings/settings-switch";
import { useSimpleMode, setSimpleMode } from "#/hooks/use-simple-mode";
import { I18nKey } from "#/i18n/declaration";

export function SimpleModeSwitch() {
  const { t } = useTranslation("openhands");
  const isEnabled = useSimpleMode();

  return (
    <SettingsSwitch
      testId="simple-mode-switch"
      isToggled={isEnabled}
      onToggle={setSimpleMode}
    >
      {t(I18nKey.SETTINGS$SIMPLE_MODE)}
    </SettingsSwitch>
  );
}
