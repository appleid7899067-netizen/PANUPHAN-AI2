import {
  AppWindow,
  Brain,
  Container,
  FlaskConical,
  Gauge,
  KeyRound,
  Puzzle,
  Palette,
  Route as RouteIcon,
  Shield,
  Users,
  Wrench,
} from "lucide-react";
import MemoryIcon from "#/icons/memory_icon.svg?react";
import { I18nKey } from "#/i18n/declaration";

export interface SettingsNavItem {
  icon: React.ReactElement;
  to: string;
  text: string;
  group: I18nKey;
  /** Short grey subline under the page title (`settings.tsx`). */
  subtitle: string;
  /** Extra search terms — the words users type that the label does not carry. */
  keywords?: string[];
}

export const OSS_NAV_ITEMS: SettingsNavItem[] = [
  {
    // Keep personal workspace preferences separate from agent configuration.
    icon: <AppWindow className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/app",
    text: "SETTINGS$NAV_APPLICATION",
    group: I18nKey.SETTINGS$GROUP_WORKSPACE,
    subtitle: "SETTINGS$PAGE_APPLICATION_SUBLINE",
    keywords: [
      "theme",
      "color",
      "language",
      "font",
      "wallpaper",
      "sound",
      "notifications",
      "git",
      "ธีม",
      "สี",
      "ภาษา",
      "ฟอนต์",
      "วอลเปเปอร์",
      "เสียง",
      "แจ้งเตือน",
    ],
  },
  {
    // This page previews the tokens and appearance used across the app.
    icon: <Palette className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/design",
    text: "SETTINGS$NAV_DESIGN",
    group: I18nKey.SETTINGS$GROUP_WORKSPACE,
    subtitle: "SETTINGS$PAGE_DESIGN_SUBLINE",
    keywords: [
      "design",
      "design system",
      "tokens",
      "colour",
      "color",
      "typography",
      "spacing",
      "radius",
      "ดีไซน์",
      "สี",
      "ตัวอักษร",
      "ระยะห่าง",
    ],
  },
  {
    icon: <Users className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/agent",
    text: "SETTINGS$NAV_AGENT",
    group: I18nKey.SETTINGS$GROUP_AGENT_SETUP,
    subtitle: "SETTINGS$PAGE_AGENT_SUBLINE",
    keywords: ["agent", "profile", "เอเจนต์", "โปรไฟล์"],
  },
  {
    icon: <RouteIcon className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/llm",
    text: "SETTINGS$NAV_LLM",
    group: I18nKey.SETTINGS$GROUP_AGENT_SETUP,
    subtitle: "SETTINGS$PAGE_LLM_PROFILES_SUBLINE",
    keywords: ["llm", "model", "provider", "api key", "โมเดล", "ผู้ให้บริการ"],
  },
  {
    icon: <RouteIcon className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/meta-llm",
    text: "SETTINGS$NAV_META_LLM",
    group: I18nKey.SETTINGS$GROUP_AGENT_SETUP,
    subtitle: "SETTINGS$PAGE_META_LLM_SUBLINE",
    keywords: [
      "model",
      "llm",
      "provider",
      "api key",
      "title",
      "โมเดล",
      "ผู้ให้บริการ",
      "คีย์",
    ],
  },
  {
    icon: <KeyRound className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/secrets",
    text: "SETTINGS$NAV_SECRETS",
    group: I18nKey.SETTINGS$GROUP_AGENT_SETUP,
    subtitle: "SECRETS$DESCRIPTION",
    keywords: ["secret", "api key", "credential", "ลับ", "รหัส", "คีย์"],
  },
  {
    icon: <Wrench className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/mcp",
    text: "MARKETPLACES$KIND_MCP",
    group: I18nKey.SETTINGS$GROUP_AGENT_SETUP,
    subtitle: "MCP$PAGE_DESCRIPTION",
    keywords: ["mcp", "server", "tool", "เซิร์ฟเวอร์", "เครื่องมือ"],
  },
  {
    icon: <Puzzle className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/skills",
    text: "SKILLS_MODAL$TITLE",
    group: I18nKey.SETTINGS$GROUP_AGENT_SETUP,
    subtitle: "SKILLS_MODAL$SECTION_PROJECT",
    keywords: ["skill", "plugin", "ทักษะ", "ส่วนเสริม"],
  },
  {
    // The agent's ``agent_context`` section, whatever the schema exposes in it
    // — today only persistent memory (``agent_context.load_memory``). Not
    // ``disabledByAcp``: the agent-server stamps the stored flag onto every
    // profile-resolved agent, ACP included.
    icon: <Brain className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/agent-context",
    text: "SETTINGS$NAV_AGENT_CONTEXT",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_AGENT_CONTEXT_SUBLINE",
    keywords: ["memory", "note", "recall", "ความจำ", "บันทึก", "จดจำ"],
  },
  {
    // User-visible notes (remember/search/edit/export). Browser-local on
    // the web; exports to the agent workspace's MEMORY.md layout.
    icon: <Brain className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/memory",
    text: "SETTINGS$NAV_MEMORY",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_MEMORY_SUBLINE",
    keywords: ["memory", "remember", "note", "ความจำ", "จดจำ", "บันทึก"],
  },
  {
    icon: <MemoryIcon width={16} height={16} />,
    to: "/settings/condenser",
    text: "SETTINGS$NAV_CONDENSER",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_CONDENSER_SUBLINE",
    keywords: [
      "condenser",
      "summarize",
      "history",
      "context window",
      "สรุป",
      "ประวัติ",
    ],
  },
  {
    icon: <Gauge className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/conversation-limits",
    text: "SETTINGS$NAV_CONVERSATION_LIMITS",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_CONVERSATION_LIMITS_SUBLINE",
    keywords: ["limits", "tokens", "timeout", "steps", "จำกัด", "โทเคน", "เวลา"],
  },
  {
    icon: <Container className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/runtime",
    text: "SETTINGS$NAV_RUNTIME",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_RUNTIME_SUBLINE",
    keywords: [
      "docker",
      "container",
      "cpus",
      "memory",
      "runtime",
      "คอนเทนเนอร์",
      "ทรัพยากร",
    ],
  },
  {
    icon: <Shield className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/verification",
    text: "SETTINGS$NAV_VERIFICATION",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_VERIFICATION_SUBLINE",
    keywords: [
      "critic",
      "security",
      "confirmation",
      "analyzer",
      "ตรวจสอบ",
      "ยืนยัน",
      "ความปลอดภัย",
    ],
  },
  {
    // Experimental features the user turns on or off, listed by the agent server.
    icon: <FlaskConical className="size-4" strokeWidth={2} aria-hidden />,
    to: "/settings/experimental",
    text: "SETTINGS$NAV_EXPERIMENTAL",
    group: I18nKey.SETTINGS$GROUP_AGENT_BEHAVIOR,
    subtitle: "SETTINGS$PAGE_EXPERIMENTAL_SUBLINE",
    keywords: [
      "experimental",
      "beta",
      "labs",
      "feature flag",
      "ทดลอง",
      "ฟีเจอร์",
    ],
  },
];

/**
 * The only OSS nav entry listed when the canvas is locked to a Cloud host —
 * i.e. deployed into SaaS / self-hosted OHE next to the OHE web app, whose own
 * settings shell (reached via "All Cloud Settings") owns everything else
 * (OHE-3168). The other pages are not reachable there either: the settings
 * layout redirects them here (OHE-3457).
 */
export const LOCKED_CLOUD_SETTINGS_NAV_PATH = "/settings/app";

/**
 * The settings pages simple mode shows up front. Simple mode (PANUPHAN AI's
 * default face for new users) folds every other settings page behind an
 * "Advanced" expander on the consolidated screen; turning it off in
 * Application settings restores the full list. Paths, not section ids —
 * see ESSENTIAL_CONSOLIDATED_SECTION_IDS for the consolidated screen's side.
 */
export const ESSENTIAL_SETTINGS_PATHS: ReadonlySet<string> = new Set([
  "/settings/app",
  "/settings/llm",
  "/settings/secrets",
  "/settings/mcp",
]);

/** Consolidated-screen section ids that stay visible in simple mode. */
export const ESSENTIAL_CONSOLIDATED_SECTION_IDS: ReadonlySet<string> = new Set([
  "application",
  "llm",
  "secrets",
  "mcp",
]);

/**
 * Every settings page now renders as a section of `/settings/app`. The rail,
 * the command menu and the route loader all resolve a legacy page path through
 * this map so a page has one address in the product.
 */
const CONSOLIDATED_SECTION_HASH: Record<string, string> = {
  "/settings/app": "application",
  "/settings/agent": "agent-profiles",
  "/settings/llm": "llm",
  "/settings/meta-llm": "meta-llm",
  "/settings/secrets": "secrets",
  "/settings/mcp": "mcp",
  "/settings/skills": "skills",
  "/settings/agent-context": "agent-context",
  "/settings/memory": "memory",
  "/settings/condenser": "condenser",
  "/settings/conversation-limits": "conversation-limits",
  "/settings/runtime": "runtime",
  "/settings/verification": "verification",
  "/settings/experimental": "experimental",
  "/settings/design": "design",
};

/** Resolve a settings page path to its consolidated section, if it has one. */
export function consolidatedSettingsPath(to: string): string {
  const sectionHash = CONSOLIDATED_SECTION_HASH[to];
  return sectionHash ? `${LOCKED_CLOUD_SETTINGS_NAV_PATH}#${sectionHash}` : to;
}
