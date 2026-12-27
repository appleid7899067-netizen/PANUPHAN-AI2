import React from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  Cpu,
  Ellipsis,
  Factory,
  LayoutDashboard,
  Plus,
  Server,
  Settings,
  Sparkles,
  Wrench,
} from "lucide-react";
import { NovaMarkButton } from "#/components/shared/buttons/nova-mark-button";
import { NavigationLink } from "#/components/shared/navigation-link";
import { getLockedCloudHost } from "#/api/agent-server-config";
import {
  automationListPath,
  getInterfaceCopy,
  hasAutomationInterface,
} from "#/manifests/automation-interface";
import {
  CUSTOMIZE_PATH,
  usePinnedHomeRoute,
} from "#/hooks/use-pinned-home-route";
import { SidebarCollapsedIconSlot } from "./sidebar-collapsed-icon-slot";
import { SidebarNavLink } from "./sidebar-nav-link";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import { StyledTooltip } from "#/components/shared/buttons/styled-tooltip";
import { BackendSelector } from "#/components/features/backends/backend-selector";
import { BackendStatusDot } from "#/components/features/backends/backend-status-dot";
import { CommandMenuTrigger } from "#/components/features/command-menu/command-menu-trigger";
import { AgentCanvasVersionTile } from "#/components/features/settings/agent-canvas-version-tile";
import { SidebarConversationList } from "./sidebar-conversation-list";
import { SidebarOnboardingChecklist } from "./sidebar-onboarding-checklist";
import AutomationsIcon from "#/icons/automations.svg?react";
import RobotIcon from "#/icons/u-robot.svg?react";
import { useUnifiedAgentProfilesAvailability } from "#/hooks/use-agent-profile-availability";
import { useSimpleMode } from "#/hooks/use-simple-mode";
import {
  SIDEBAR_COLLAPSE_TOGGLE_OVERLAY_CLASS,
  SIDEBAR_COLLAPSED_LOGO_WRAPPER_CLASS,
  SIDEBAR_ICON_BUTTON_CLASS,
  SIDEBAR_ICON_SLOT_CLASS,
  SIDEBAR_ROW_INTERACTIVE_CLASS,
  sidebarHeaderRowClassName,
  sidebarNavLabelClassName,
  sidebarNavListClassName,
  sidebarNavRowClassName,
} from "./sidebar-layout";
import { useCanvasExtensionsRuntime } from "#/components/features/canvas-extensions/canvas-extensions-runtime";
import { useFactoriesSupported } from "#/hooks/query/use-factories";
import { FACTORIES_PATH } from "#/constants/factories";
import { useFactoryContext } from "#/hooks/use-factory-context";
import { CanvasExtensionIcon } from "#/components/features/canvas-extensions/canvas-extension-icon";
import type { Backend } from "#/api/backend-registry/types";
import { useProjectsEnabled } from "#/hooks/query/use-projects";
import { useProjectView } from "#/hooks/query/use-conversation-project";
import { useActiveConversation } from "#/hooks/query/use-active-conversation";
import { useOptionalConversationId } from "#/hooks/use-conversation-id";
import { useProjectsNavStore } from "#/stores/projects-nav-store";
import {
  SidebarProjectsNavItem,
  SidebarProjectsSection,
} from "./sidebar-projects";

const ICON_SIZE = 18;
const SIDEBAR_MARK_SIZE = 24;

export interface SidebarRailBodyProps {
  collapsed: boolean;
  showCollapseToggle: boolean;
  showMobileCloseButton?: boolean;
  onCloseMobile?: () => void;
  collapseToggleLabel: string;
  onCollapse: () => void;
  onExpand: () => void;
  showCollapsedExpandButton: boolean;
  isExtensionsActive: boolean;
  currentPath: string;
  activeBackend: Backend;
  activeOrgId: string | null;
  activeBackendHealth: { isConnected: boolean | null } | undefined;
  collapsedBackendPopoverOpen: boolean;
  setCollapsedBackendPopoverOpen: (open: boolean) => void;
  collapsedBackendPopoverRef: React.RefObject<HTMLDivElement | null>;
  collapsedBackendCloseTimer: React.MutableRefObject<ReturnType<
    typeof setTimeout
  > | null>;
  onOpenAddBackend: () => void;
  onOpenManageBackends: () => void;
}

export function SidebarRailBody({
  collapsed,
  showCollapseToggle,
  showMobileCloseButton = false,
  onCloseMobile,
  collapseToggleLabel,
  onCollapse,
  onExpand,
  showCollapsedExpandButton,
  isExtensionsActive,
  currentPath,
  activeBackend,
  activeOrgId,
  activeBackendHealth,
  collapsedBackendPopoverOpen,
  setCollapsedBackendPopoverOpen,
  collapsedBackendPopoverRef,
  collapsedBackendCloseTimer,
  onOpenAddBackend,
  onOpenManageBackends,
}: SidebarRailBodyProps) {
  const { t } = useTranslation("openhands");
  const agentProfilesAvailable = useUnifiedAgentProfilesAvailability();
  const projectsEnabled = useProjectsEnabled();
  const inProject = useProjectView() !== undefined;
  const pathOutsideProject = useProjectsNavStore(
    (state) => state.pathOutsideProject,
  );
  const rememberPathOutsideProject = useProjectsNavStore(
    (state) => state.rememberPathOutsideProject,
  );
  // Back leaves a project for the last page the user saw outside one. A
  // conversation still loading may turn out to be in a project, so it waits.
  const { conversationId } = useOptionalConversationId();
  const { data: activeConversation } = useActiveConversation();
  const settled = !conversationId || activeConversation !== undefined;
  React.useEffect(() => {
    if (projectsEnabled && !inProject && settled) {
      rememberPathOutsideProject(currentPath);
    }
  }, [
    projectsEnabled,
    inProject,
    settled,
    currentPath,
    rememberPathOutsideProject,
  ]);
  const { pages: canvasExtensionPages } = useCanvasExtensionsRuntime();
  const backendCloseTimerRef = collapsedBackendCloseTimer;
  const { isPinnedRoute, togglePinnedRoute } = usePinnedHomeRoute();
  const [backendMenuOpen, setBackendMenuOpen] = React.useState(false);
  const isSimpleMode = useSimpleMode();
  // Simple mode folds the advanced rail entries (dashboard, agents,
  // customize, skills, tools, factories, canvas extensions) behind one
  // "More" expander; every route stays reachable. Start expanded when the
  // user lands directly on an advanced page so the rail shows where they are.
  const [showAdvanced, setShowAdvanced] = React.useState(() => {
    const advancedPaths = [
      "/dashboard",
      "/agents",
      CUSTOMIZE_PATH,
      "/skills",
      "/tools",
      FACTORIES_PATH,
    ];
    return (
      advancedPaths.some(
        (path) => currentPath === path || currentPath.startsWith(`${path}/`),
      ) ||
      canvasExtensionPages.some(
        (page) =>
          currentPath === page.href || currentPath.startsWith(`${page.href}/`),
      )
    );
  });
  const { isSupported: isFactoriesSupported } = useFactoriesSupported();
  // Setup and detail pages opened from a factory keep Factories selected.
  const inFactoryFlow = useFactoryContext() !== null && isFactoriesSupported;

  const buildPinAction = (path: string, testId: string) => {
    const pinned = isPinnedRoute(path);
    return {
      pinned,
      onToggle: () => togglePinnedRoute(path),
      label: pinned
        ? t(I18nKey.SIDEBAR$UNPIN_AS_HOME)
        : t(I18nKey.SIDEBAR$PIN_AS_HOME),
      testId,
    };
  };

  const isCloudBackend = activeBackend.kind === "cloud";
  // `org` is consumed by the cloud settings loader so the page opens on the
  // org that is active here instead of the cloud's last-used org.
  const cloudSettingsOrgQuery = activeOrgId
    ? `?org=${encodeURIComponent(activeOrgId)}`
    : "";
  const cloudSettingsUrl = isCloudBackend
    ? `${activeBackend.host.replace(/\/+$/, "")}/settings${cloudSettingsOrgQuery}`
    : null;
  // Locked-to-Cloud (SaaS / self-hosted OHE) serves the canvas at /canvas on
  // the cloud host itself, so cloud settings open in this tab and Back
  // returns here (OHE-3242). Standalone / Electron keep the new tab.
  const isLockedToCloud = getLockedCloudHost() !== null;

  // Rail entries as fragments so simple mode can regroup them
  // (essentials first, the rest behind the "More" expander)
  // without changing the full-mode order.
  const dashboardLink = (
    <SidebarNavLink
      to="/dashboard"
      label={t(I18nKey.NAV$DASHBOARD)}
      testId="sidebar-dashboard-link"
      collapsed={collapsed}
      icon={<LayoutDashboard width={ICON_SIZE} height={ICON_SIZE} />}
      pinAction={buildPinAction(
        "/dashboard",
        "sidebar-pin-home-toggle-dashboard",
      )}
    />
  );
  const newChatLink = (
    <SidebarNavLink
      to="/conversations"
      end
      label={t(I18nKey.SIDEBAR$NEW_CHAT)}
      testId="sidebar-conversations-link"
      collapsed={collapsed}
      icon={<Plus width={ICON_SIZE} height={ICON_SIZE} />}
    />
  );
  const customizeLink = (
    <SidebarNavLink
      to={CUSTOMIZE_PATH}
      label={t(I18nKey.NAV$CUSTOMIZE)}
      testId="sidebar-skills-link"
      collapsed={collapsed}
      forceActive={isExtensionsActive}
      pinAction={buildPinAction(
        CUSTOMIZE_PATH,
        "sidebar-pin-home-toggle-customize",
      )}
      icon={
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width={ICON_SIZE}
          height={ICON_SIZE}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z" />
          <path d="m7 16.5-4.74-2.85" />
          <path d="m7 16.5 5-3" />
          <path d="M7 16.5v5.17" />
          <path d="M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z" />
          <path d="m17 16.5-5-3" />
          <path d="m17 16.5 4.74-2.85" />
          <path d="m17 16.5v5.17" />
          <path d="M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z" />
          <path d="M12 8 7.26 5.15" />
          <path d="m12 8 4.74-2.85" />
          <path d="M12 13.5V8" />
        </svg>
      }
    />
  );
  const modelsLink = (
    <SidebarNavLink
      to="/settings/llm"
      label={t(I18nKey.NAV$MODELS)}
      testId="sidebar-models-link"
      collapsed={collapsed}
      icon={<Cpu width={ICON_SIZE} height={ICON_SIZE} />}
      pinAction={buildPinAction(
        "/settings/llm",
        "sidebar-pin-home-toggle-models",
      )}
    />
  );
  const skillsLink = (
    <SidebarNavLink
      to="/skills"
      label={t(I18nKey.NAV$SKILLS)}
      testId="sidebar-skills-nav-link"
      collapsed={collapsed}
      icon={<Sparkles width={ICON_SIZE} height={ICON_SIZE} />}
      pinAction={buildPinAction("/skills", "sidebar-pin-home-toggle-skills")}
    />
  );
  const toolsLink = (
    <SidebarNavLink
      to="/tools"
      label={t(I18nKey.NAV$TOOLS)}
      testId="sidebar-tools-link"
      collapsed={collapsed}
      icon={<Wrench width={ICON_SIZE} height={ICON_SIZE} />}
      pinAction={buildPinAction("/tools", "sidebar-pin-home-toggle-tools")}
    />
  );
  const agentsLink = agentProfilesAvailable ? (
    <SidebarNavLink
      to="/agents"
      label={t(I18nKey.SIDEBAR$AGENTS)}
      testId="sidebar-agents-link"
      collapsed={collapsed}
      icon={<RobotIcon width={ICON_SIZE} height={ICON_SIZE} />}
      pinAction={buildPinAction("/agents", "sidebar-pin-home-toggle-agents")}
    />
  ) : null;
  /* The interface manifest owns this entry's label, so an absent
     manifest leaves the rail without it rather than with host copy. */
  const automationsLink = hasAutomationInterface() ? (
    <SidebarNavLink
      to={automationListPath()}
      label={getInterfaceCopy().sidebarLabel}
      testId="sidebar-automations-link"
      collapsed={collapsed}
      forceInactive={inFactoryFlow}
      icon={<AutomationsIcon width={ICON_SIZE} height={ICON_SIZE} />}
      pinAction={buildPinAction(
        automationListPath(),
        "sidebar-pin-home-toggle-automations",
      )}
    />
  ) : null;
  const projectsNavItem = projectsEnabled ? (
    <SidebarProjectsNavItem collapsed={collapsed} />
  ) : null;
  const factoriesLink =
    hasAutomationInterface() && isFactoriesSupported ? (
      <SidebarNavLink
        to={FACTORIES_PATH}
        label={t(I18nKey.FACTORIES$NAV_LABEL)}
        testId="sidebar-factories-link"
        collapsed={collapsed}
        forceActive={inFactoryFlow}
        icon={<Factory width={ICON_SIZE} height={ICON_SIZE} />}
      />
    ) : null;
  const extensionLinks = canvasExtensionPages.map((page) => (
    <SidebarNavLink
      key={`${page.extension.name}:${page.contribution.id}`}
      to={page.href}
      label={page.contribution.nav_label || page.contribution.title}
      testId={`sidebar-canvas-extension-${page.extension.name}-${page.contribution.id}`}
      collapsed={collapsed}
      icon={<CanvasExtensionIcon extension={page.extension} size={ICON_SIZE} />}
    />
  ));

  // Expanded-sidebar Settings entry, pinned in the footer above the
  // backend selector. The collapsed rail has its icon-only variant below,
  // but the expanded rail previously offered no visible way into Settings
  // (only Models, which lands mid-settings) — and simple mode also
  // disables the command menu, so the gear row must always be here.
  const settingsLink =
    isCloudBackend && cloudSettingsUrl ? (
      <a
        href={cloudSettingsUrl}
        target={isLockedToCloud ? undefined : "_blank"}
        rel={isLockedToCloud ? undefined : "noopener noreferrer"}
        data-testid="sidebar-settings-link"
        aria-label={t(I18nKey.SIDEBAR$SETTINGS)}
        className={cn(
          sidebarNavRowClassName({ collapsed: false }),
          SIDEBAR_ROW_INTERACTIVE_CLASS.idle,
        )}
      >
        <span className={SIDEBAR_ICON_SLOT_CLASS}>
          <Settings width={ICON_SIZE} height={ICON_SIZE} />
        </span>
        <span className={sidebarNavLabelClassName(false)}>
          {t(I18nKey.SIDEBAR$SETTINGS)}
        </span>
      </a>
    ) : (
      <SidebarNavLink
        to="/settings"
        label={t(I18nKey.SIDEBAR$SETTINGS)}
        testId="sidebar-settings-link"
        collapsed={false}
        icon={<Settings width={ICON_SIZE} height={ICON_SIZE} />}
      />
    );

  const moreLabel = t(I18nKey.CONVERSATION_PANEL$MORE);
  const moreToggleButton = (
    <button
      type="button"
      data-testid="sidebar-more-toggle"
      aria-expanded={showAdvanced}
      aria-label={moreLabel}
      onClick={() => setShowAdvanced((value) => !value)}
      className={cn(
        sidebarNavRowClassName({ collapsed }),
        !collapsed && SIDEBAR_ROW_INTERACTIVE_CLASS.idle,
      )}
    >
      {collapsed ? (
        <SidebarCollapsedIconSlot active={showAdvanced}>
          <Ellipsis width={ICON_SIZE} height={ICON_SIZE} />
        </SidebarCollapsedIconSlot>
      ) : (
        <span className={SIDEBAR_ICON_SLOT_CLASS}>
          <ChevronRight
            width={ICON_SIZE}
            height={ICON_SIZE}
            className={cn("transition-transform", showAdvanced && "rotate-90")}
          />
        </span>
      )}
      <span className={sidebarNavLabelClassName(collapsed)}>{moreLabel}</span>
    </button>
  );
  const moreToggle = collapsed ? (
    <StyledTooltip content={moreLabel} placement="right">
      {moreToggleButton}
    </StyledTooltip>
  ) : (
    moreToggleButton
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className={sidebarHeaderRowClassName(collapsed)}>
        <div
          className={cn(
            collapsed && showCollapseToggle
              ? SIDEBAR_COLLAPSED_LOGO_WRAPPER_CLASS
              : "flex min-w-0 shrink-0 items-center",
          )}
        >
          <div
            className={cn(
              "flex items-center",
              collapsed &&
                showCollapseToggle &&
                "h-full w-full justify-start pl-2.5 transition-opacity duration-150",
              collapsed && showCollapsedExpandButton && "opacity-0",
            )}
          >
            <NovaMarkButton
              size={SIDEBAR_MARK_SIZE}
              className={cn(SIDEBAR_ICON_SLOT_CLASS, "overflow-visible")}
            />
            {!collapsed ? (
              <span className="ml-2.5 select-none truncate text-sm-plus font-bold tracking-tight text-contrast">
                {t(I18nKey.BRANDING$NOVAAGENT_NAME)}
              </span>
            ) : null}
          </div>
          {collapsed && showCollapseToggle ? (
            <button
              type="button"
              data-testid="sidebar-collapse-toggle"
              aria-pressed={collapsed}
              aria-label={collapseToggleLabel}
              onClick={onExpand}
              className={cn(
                SIDEBAR_COLLAPSE_TOGGLE_OVERLAY_CLASS,
                showCollapsedExpandButton
                  ? "opacity-100 pointer-events-auto"
                  : "opacity-0 pointer-events-none",
              )}
            >
              <ChevronRight width={14} height={14} />
            </button>
          ) : null}
        </div>
        {!collapsed && showCollapseToggle ? (
          <button
            type="button"
            data-testid="sidebar-collapse-toggle"
            aria-pressed={collapsed}
            aria-label={collapseToggleLabel}
            onClick={onCollapse}
            className={cn(
              "hidden md:inline-flex ml-auto",
              SIDEBAR_ICON_BUTTON_CLASS,
              "text-muted hover:text-contrast hover:bg-surface-raised",
            )}
          >
            <ChevronLeft width={14} height={14} />
          </button>
        ) : null}
        {!collapsed && showMobileCloseButton ? (
          <button
            type="button"
            data-testid="sidebar-mobile-drawer-close"
            onClick={onCloseMobile}
            aria-label={t(I18nKey.SIDEBAR$CLOSE_MENU)}
            className={cn(
              "inline-flex ml-auto",
              SIDEBAR_ICON_BUTTON_CLASS,
              "text-muted hover:text-contrast hover:bg-surface-raised",
            )}
          >
            <ChevronLeft width={14} height={14} />
          </button>
        ) : null}
      </div>

      <nav className={sidebarNavListClassName(collapsed)}>
        {inProject ? (
          // A project has the sidebar to itself: the app's navigation gives
          // way to one row that leads back to where the user came from.
          <SidebarNavLink
            to={pathOutsideProject}
            end
            forceInactive
            label={t(I18nKey.PROJECTS$BACK)}
            testId="sidebar-projects-back"
            collapsed={collapsed}
            icon={<ChevronLeft width={ICON_SIZE} height={ICON_SIZE} />}
          />
        ) : (
          <>
            {isSimpleMode ? (
              <>
                {newChatLink}
                {modelsLink}
                {automationsLink}
                {projectsNavItem}
                {moreToggle}
                {showAdvanced ? (
                  <>
                    {dashboardLink}
                    {agentsLink}
                    {customizeLink}
                    {skillsLink}
                    {toolsLink}
                    {factoriesLink}
                    {extensionLinks}
                  </>
                ) : null}
              </>
            ) : (
              <>
                <CommandMenuTrigger collapsed={collapsed} />
                {dashboardLink}
                {newChatLink}
                {agentsLink}
                {customizeLink}
                {modelsLink}
                {skillsLink}
                {toolsLink}
                {automationsLink}
                {projectsNavItem}
                {factoriesLink}
                {extensionLinks}
              </>
            )}
          </>
        )}
      </nav>

      {projectsEnabled && !collapsed && !inProject ? (
        <SidebarProjectsSection />
      ) : null}

      <SidebarConversationList collapsed={collapsed} />

      {collapsed && showCollapseToggle ? (
        <nav
          className={cn(
            sidebarNavListClassName(collapsed),
            "mt-auto pb-2 cursor-pointer",
          )}
        >
          <StyledTooltip
            content={t(I18nKey.SIDEBAR$SETTINGS)}
            placement="right"
          >
            {isCloudBackend && cloudSettingsUrl ? (
              <a
                href={cloudSettingsUrl}
                target={isLockedToCloud ? undefined : "_blank"}
                rel={isLockedToCloud ? undefined : "noopener noreferrer"}
                data-testid="collapsed-settings-link"
                aria-label={t(I18nKey.SIDEBAR$SETTINGS)}
                className={sidebarNavRowClassName({ collapsed: true })}
              >
                <SidebarCollapsedIconSlot active={false}>
                  <Settings width={ICON_SIZE} height={ICON_SIZE} />
                </SidebarCollapsedIconSlot>
                <span className={sidebarNavLabelClassName(true)}>
                  {t(I18nKey.SIDEBAR$SETTINGS)}
                </span>
              </a>
            ) : (
              <NavigationLink
                to="/settings"
                data-testid="collapsed-settings-link"
                aria-label={t(I18nKey.SIDEBAR$SETTINGS)}
                className={sidebarNavRowClassName({ collapsed: true })}
              >
                <SidebarCollapsedIconSlot
                  active={currentPath.startsWith("/settings")}
                >
                  <Settings width={ICON_SIZE} height={ICON_SIZE} />
                </SidebarCollapsedIconSlot>
                <span className={sidebarNavLabelClassName(true)}>
                  {t(I18nKey.SIDEBAR$SETTINGS)}
                </span>
              </NavigationLink>
            )}
          </StyledTooltip>
          <div
            className="relative"
            ref={collapsedBackendPopoverRef}
            onMouseEnter={() => {
              if (backendCloseTimerRef.current) {
                clearTimeout(backendCloseTimerRef.current);
                backendCloseTimerRef.current = null;
              }
              setCollapsedBackendPopoverOpen(true);
            }}
            onMouseLeave={() => {
              backendCloseTimerRef.current = setTimeout(
                () => setCollapsedBackendPopoverOpen(false),
                150,
              );
            }}
          >
            <button
              type="button"
              data-testid="collapsed-backend-selector-link"
              aria-label={t(I18nKey.BACKEND$MANAGE)}
              aria-expanded={collapsedBackendPopoverOpen}
              onMouseDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
              }}
              onMouseUp={(event) => event.stopPropagation()}
              className={cn(
                sidebarNavRowClassName({ collapsed: true }),
                "relative",
              )}
            >
              <SidebarCollapsedIconSlot active={collapsedBackendPopoverOpen}>
                <span className="relative inline-flex size-4.5 shrink-0 items-center justify-center">
                  <BackendStatusDot
                    isConnected={activeBackendHealth?.isConnected ?? null}
                    className="absolute -left-0.5 -top-0.5 z-1 pointer-events-none"
                  />
                  <Server width={ICON_SIZE} height={ICON_SIZE} />
                </span>
              </SidebarCollapsedIconSlot>
              <span className={sidebarNavLabelClassName(true)}>
                {t(I18nKey.BACKEND$MANAGE)}
              </span>
            </button>
            {collapsedBackendPopoverOpen ? (
              <div
                className="absolute sidebar-backend-popover-offset left-full pl-2.5 z-40 w-68"
                onClick={(event) => event.stopPropagation()}
              >
                <BackendSelector
                  sidebarCollapsed={collapsed}
                  hideTrigger
                  defaultOpen
                  openUpward
                  onSelectOption={() => setCollapsedBackendPopoverOpen(false)}
                  onOpenAddBackend={onOpenAddBackend}
                  onOpenManageBackends={onOpenManageBackends}
                />
              </div>
            ) : null}
          </div>
        </nav>
      ) : null}

      {!collapsed ? (
        <>
          {!isSimpleMode && (
            <>
              {/* Keep the card's space while the backend menu covers it, so the
              list above doesn't jump when the menu opens on hover. */}
              <div
                className={cn(
                  "mb-2 shrink-0 pr-2.5",
                  backendMenuOpen && "invisible",
                )}
              >
                <SidebarOnboardingChecklist collapsed={collapsed} />
              </div>
            </>
          )}
          <div
            className={cn(
              "flex flex-col items-stretch max-w-none box-border shrink-0 gap-2",
              "-ml-2.5 sidebar-section-bleed-width border-t border-border pt-2 px-2.5",
            )}
          >
            {!isSimpleMode && <AgentCanvasVersionTile hideWhenUpToDate />}
            {settingsLink}
            <BackendSelector
              sidebarCollapsed={collapsed}
              openUpward
              onMenuOpenChange={setBackendMenuOpen}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
