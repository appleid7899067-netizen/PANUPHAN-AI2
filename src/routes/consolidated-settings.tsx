import * as React from "react";
import AppSettingsScreen from "./app-settings";
import AgentContextSettingsScreen from "./agent-context-settings";
import CondenserSettingsScreen from "./condenser-settings";
import ConversationLimitsSettingsScreen from "./conversation-limits-settings";
import DesignSystemPage from "./design-system-settings";
import ExperimentalSettingsScreen from "./experimental-settings";
import RuntimeSettingsScreen from "./runtime-settings";
import VerificationSettingsRoute from "./verification-settings";
import MCPPage from "./mcp-settings";
import { LlmSettingsScreen } from "./llm-settings";
import { MetaLlmSettingsView } from "#/components/features/settings/meta-llm-profiles";
import { AgentProfilesLocalView } from "#/components/features/settings/agent-profiles";
import { SecretsSettingsScreen } from "./secrets-settings";
import { SkillsSettingsScreen } from "./skills-settings";
import { MemorySettingsScreen } from "./memory-settings";
import { Typography } from "#/ui/typography";
import { useTranslation } from "react-i18next";
import { I18nKey } from "#/i18n/declaration";
import { useActiveBackend } from "#/contexts/active-backend-context";
import { useLocation } from "react-router";
import { useSimpleMode } from "#/hooks/use-simple-mode";
import { ESSENTIAL_CONSOLIDATED_SECTION_IDS } from "#/constants/settings-nav";

// Every section carries its own heading, so the shell's page title would only
// repeat the first one.
export const handle = { hideTitle: true };

/**
 * The router scrolls to `#section` once, but sections above it load their
 * settings asynchronously and grow afterwards, which leaves a deep link parked
 * on the wrong section. Follow the target's container until it settles, and
 * stop as soon as the user scrolls themselves.
 */
function useHashScrollSettle(hash: string) {
  React.useEffect(() => {
    const id = hash.replace(/^#/, "");
    if (!id) return;

    const target = document.getElementById(id);
    if (!target) return;

    let cancelled = false;
    const scrollToTarget = () => {
      if (!cancelled) target.scrollIntoView({ block: "start" });
    };
    scrollToTarget();

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(scrollToTarget);
    const container = target.parentElement;
    if (container) observer?.observe(container);
    const stopObserving = window.setTimeout(() => observer?.disconnect(), 2500);

    const cancel = () => {
      cancelled = true;
      observer?.disconnect();
    };
    const options: AddEventListenerOptions = { passive: true };
    window.addEventListener("wheel", cancel, options);
    window.addEventListener("touchstart", cancel, options);
    window.addEventListener("keydown", cancel, options);

    return () => {
      observer?.disconnect();
      window.clearTimeout(stopObserving);
      window.removeEventListener("wheel", cancel, options);
      window.removeEventListener("touchstart", cancel, options);
      window.removeEventListener("keydown", cancel, options);
    };
  }, [hash]);
}

function SettingsSection({
  id,
  title,
  subtitle,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 border-b border-border pb-8 last:border-b-0"
      data-testid={`settings-section-${id}`}
    >
      <div className="mb-5 space-y-1">
        <Typography.H3>{title}</Typography.H3>
        {subtitle ? (
          <p className="text-sm leading-5 text-tertiary-light">{subtitle}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

// Advanced section ids, named once so the `id` attribute and the
// simple-mode gate below can never drift apart.
const SECTION_AGENT_PROFILES = "agent-profiles";
const SECTION_META_LLM = "meta-llm";
const SECTION_SKILLS = "skills";
const SECTION_AGENT_CONTEXT = "agent-context";
const SECTION_MEMORY = "memory";
const SECTION_CONDENSER = "condenser";
const SECTION_CONVERSATION_LIMITS = "conversation-limits";
const SECTION_RUNTIME = "runtime";
const SECTION_VERIFICATION = "verification";
const SECTION_EXPERIMENTAL = "experimental";
const SECTION_DESIGN = "design";

export default function ConsolidatedSettingsScreen() {
  const { t } = useTranslation("openhands");
  const { backend } = useActiveBackend();
  const { hash } = useLocation();
  useHashScrollSettle(hash);
  // Locally each agent profile owns the condenser and meta-profile routing, so
  // the nav lists neither; rendering them here would trip their own
  // redirect-to-/agents guard and navigate the whole page away.
  const isCloud = backend.kind === "cloud";

  // Simple mode renders only the essential sections and folds the rest
  // behind one expander. A deep link into an advanced section still opens
  // it, so rail links, bookmarks and search results keep working.
  const isSimpleMode = useSimpleMode();
  const hashId = hash.replace(/^#/, "");
  const [showAdvanced, setShowAdvanced] = React.useState(
    () => hashId !== "" && !ESSENTIAL_CONSOLIDATED_SECTION_IDS.has(hashId),
  );
  React.useEffect(() => {
    if (
      isSimpleMode &&
      hashId !== "" &&
      !ESSENTIAL_CONSOLIDATED_SECTION_IDS.has(hashId)
    ) {
      setShowAdvanced(true);
    }
  }, [hashId, isSimpleMode]);
  const showSection = (id: string) =>
    !isSimpleMode || showAdvanced || ESSENTIAL_CONSOLIDATED_SECTION_IDS.has(id);

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection
        id="application"
        title={t(I18nKey.SETTINGS$NAV_APPLICATION)}
      >
        <AppSettingsScreen />
      </SettingsSection>

      {showSection(SECTION_AGENT_PROFILES) && (
        <SettingsSection
          id={SECTION_AGENT_PROFILES}
          title={t(I18nKey.SETTINGS$NAV_AGENT)}
        >
          <AgentProfilesLocalView />
        </SettingsSection>
      )}

      <SettingsSection id="llm" title={t(I18nKey.SETTINGS$NAV_LLM)}>
        <LlmSettingsScreen embedded />
      </SettingsSection>

      {isCloud && showSection(SECTION_META_LLM) && (
        <SettingsSection
          id={SECTION_META_LLM}
          title={t(I18nKey.SETTINGS$NAV_META_LLM)}
        >
          <MetaLlmSettingsView />
        </SettingsSection>
      )}

      <SettingsSection id="secrets" title={t(I18nKey.SETTINGS$NAV_SECRETS)}>
        <SecretsSettingsScreen />
      </SettingsSection>

      <SettingsSection id="mcp" title={t(I18nKey.MARKETPLACES$KIND_MCP)}>
        <MCPPage />
      </SettingsSection>
      {isSimpleMode && !showAdvanced ? (
        <button
          type="button"
          data-testid="settings-show-advanced-settings"
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced(true)}
          className="w-fit cursor-pointer rounded-md border border-border px-3 py-2 text-sm text-contrast hover:bg-surface-raised"
        >
          {t(I18nKey.SETTINGS$ADVANCED)}
        </button>
      ) : null}

      {showSection(SECTION_SKILLS) && (
        <SettingsSection
          id={SECTION_SKILLS}
          title={t(I18nKey.SKILLS_MODAL$TITLE)}
        >
          <SkillsSettingsScreen embedded />
        </SettingsSection>
      )}

      {showSection(SECTION_AGENT_CONTEXT) && (
        <SettingsSection
          id={SECTION_AGENT_CONTEXT}
          title={t(I18nKey.SETTINGS$NAV_AGENT_CONTEXT)}
        >
          <AgentContextSettingsScreen />
        </SettingsSection>
      )}

      {showSection(SECTION_MEMORY) && (
        <SettingsSection
          id={SECTION_MEMORY}
          title={t(I18nKey.SETTINGS$NAV_MEMORY)}
          subtitle={t(I18nKey.SETTINGS$PAGE_MEMORY_SUBLINE)}
        >
          <MemorySettingsScreen />
        </SettingsSection>
      )}

      {isCloud && showSection(SECTION_CONDENSER) && (
        <SettingsSection
          id={SECTION_CONDENSER}
          title={t(I18nKey.SETTINGS$NAV_CONDENSER)}
        >
          <CondenserSettingsScreen />
        </SettingsSection>
      )}

      {showSection(SECTION_CONVERSATION_LIMITS) && (
        <SettingsSection
          id={SECTION_CONVERSATION_LIMITS}
          title={t(I18nKey.SETTINGS$NAV_CONVERSATION_LIMITS)}
        >
          <ConversationLimitsSettingsScreen />
        </SettingsSection>
      )}

      {showSection(SECTION_RUNTIME) && (
        <SettingsSection
          id={SECTION_RUNTIME}
          title={t(I18nKey.SETTINGS$NAV_RUNTIME)}
        >
          <RuntimeSettingsScreen />
        </SettingsSection>
      )}

      {showSection(SECTION_VERIFICATION) && (
        <SettingsSection
          id={SECTION_VERIFICATION}
          title={t(I18nKey.SETTINGS$NAV_VERIFICATION)}
        >
          <VerificationSettingsRoute />
        </SettingsSection>
      )}

      {showSection(SECTION_EXPERIMENTAL) && (
        <SettingsSection
          id={SECTION_EXPERIMENTAL}
          title={t(I18nKey.SETTINGS$NAV_EXPERIMENTAL)}
        >
          <ExperimentalSettingsScreen />
        </SettingsSection>
      )}

      {showSection(SECTION_DESIGN) && (
        <SettingsSection
          id={SECTION_DESIGN}
          title={t(I18nKey.SETTINGS$NAV_DESIGN)}
        >
          <DesignSystemPage />
        </SettingsSection>
      )}
    </div>
  );
}
