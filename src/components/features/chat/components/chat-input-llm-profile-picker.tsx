import React from "react";
import { useTranslation } from "react-i18next";
import { useChatInputLlmProfileState } from "#/hooks/use-chat-input-llm-profile-state";
import { useChatInputProfileState } from "#/hooks/use-chat-input-profile-state";
import { useOptionalConversationId } from "#/hooks/use-conversation-id";
import { ComboboxCaretInline } from "#/ui/combobox-caret";
import SettingsGearIcon from "#/icons/settings-gear.svg?react";
import CheckIcon from "#/icons/checkmark.svg?react";
import { PlugZap, Sparkles } from "lucide-react";
import RobotIcon from "#/icons/u-robot.svg?react";
import { useClickOutsideElement } from "#/hooks/use-click-outside-element";
import { useCloseOnEscape } from "#/hooks/use-close-on-escape";
import { NavigationLink } from "#/components/shared/navigation-link";
import { ContextMenu } from "#/ui/context-menu";
import { ContextMenuListItem } from "#/components/features/context-menu/context-menu-list-item";
import { Divider } from "#/ui/divider";
import { Typography } from "#/ui/typography";
import { I18nKey } from "#/i18n/declaration";
import { cn } from "#/utils/utils";
import { getLockedCloudHost } from "#/api/agent-server-config";
import { chatInputPillButtonClassName } from "#/utils/form-control-classes";
import { useFreeModels } from "#/hooks/query/use-free-models";
import { formatModelPillLabel } from "#/utils/format-model-name";
import { useModelCatalogWarning } from "#/hooks/use-model-catalog-warning";
import { ModelCatalogWarning } from "#/components/shared/model-catalog-warning";
import { ExternalApiModal } from "#/components/features/settings/llm-profiles/external-api-modal";
import {
  ModelMenuSearchItem,
  ModelPickerSearchInput,
} from "#/components/shared/model-picker/model-picker-search-field";
import { filterItemsByQuery, groupItemsByTitle } from "#/utils/model-picker";
import { extractModelAndProvider } from "#/utils/extract-model-and-provider";
import { mapProvider } from "#/utils/map-provider";

const PROFILE_LABEL_MAX_CHARS = 18;

function truncateLabel(label: string): string {
  return label.length <= PROFILE_LABEL_MAX_CHARS
    ? label
    : `${label.slice(0, PROFILE_LABEL_MAX_CHARS)}…`;
}

interface ChatInputLlmProfileMenuContentProps {
  onClose: () => void;
  dividerInset?: "menu";
  settingsLinkClassName?: string;
  settingsIconClassName?: string;
  onAddProfileToConversation?: () => void;
  onAddExternalApi?: () => void;
}

/**
 * The in-conversation OpenHands LLM-profile switcher list. Selecting a profile
 * live-swaps the running conversation's LLM via `/switch_profile` (the ACP
 * analog is {@link ChatInputModelMenuContent}). Shared by the inline pill and
 * the chat-input overflow submenu.
 */
export function ChatInputLlmProfileMenuContent({
  onClose,
  dividerInset,
  settingsLinkClassName,
  settingsIconClassName,
  onAddProfileToConversation,
  onAddExternalApi,
}: ChatInputLlmProfileMenuContentProps) {
  const { t } = useTranslation("openhands");
  const freeModels = useFreeModels();
  const isModelUnlisted = useModelCatalogWarning();
  const {
    profiles,
    currentProfileName,
    currentProfileModel,
    canSwitchProfile,
    selectProfile,
  } = useChatInputLlmProfileState();
  // A read-only surface (a cloud start-task route) still names the active
  // profile — the same shape ChatInputModelMenuContent uses when the ACP
  // picker is gated off.
  const showProfileList = canSwitchProfile && profiles.length > 0;
  const readOnlyProfileName = canSwitchProfile ? null : currentProfileName;
  // Locked-to-Cloud blocks the Canvas LLM page this links to (OHE-3457).
  const agentProfileState = useChatInputProfileState();
  const showSettingsLink =
    agentProfileState.isAvailable &&
    getLockedCloudHost() === null &&
    !onAddProfileToConversation;

  const handleSelect = (profileName: string) => {
    selectProfile(profileName);
    onClose();
  };

  const [profileQuery, setProfileQuery] = React.useState("");
  const filteredProfiles = filterItemsByQuery(profiles, profileQuery, (p) => [
    p.name,
    p.model,
  ]);
  const profileSections = groupItemsByTitle(filteredProfiles, (p) => {
    const provider = p.model ? extractModelAndProvider(p.model).provider : null;
    return provider ? mapProvider(provider) : null;
  });
  const showSectionHeaders =
    profileSections.length > 1 && profileSections.some((s) => s.title !== null);

  const renderProfileOption = (profile: (typeof profiles)[number]) => {
    const isCurrent = profile.name === currentProfileName;
    const displayModel = formatModelPillLabel(profile.model, freeModels);
    return (
      <ContextMenuListItem
        key={profile.name}
        testId={`chat-input-llm-profile-option-${profile.name}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (isCurrent) {
            onClose();
            return;
          }
          handleSelect(profile.name);
        }}
        className={cn(
          "flex flex-col items-stretch gap-0.5",
          isCurrent && "bg-interactive-hover",
        )}
      >
        <span className="flex items-center gap-2">
          <span
            className="flex-1 truncate text-sm leading-5"
            title={profile.model ?? profile.name}
          >
            {profile.name}
          </span>
          {isCurrent && (
            <CheckIcon
              width={14}
              height={14}
              className="shrink-0"
              aria-hidden
            />
          )}
        </span>
        {displayModel && (
          <span className="block truncate text-xs leading-4 text-muted">
            {displayModel}
          </span>
        )}
        {isModelUnlisted(profile.model) && <ModelCatalogWarning />}
      </ContextMenuListItem>
    );
  };

  return (
    <>
      {showProfileList && (
        <>
          {profiles.length > 4 && (
            <ModelMenuSearchItem
              value={profileQuery}
              onChange={setProfileQuery}
              placeholder={t(I18nKey.MODEL_PICKER$SEARCH_MODELS)}
              testId="chat-input-llm-profile-search"
              focusOnMount
            />
          )}
          {/* role="presentation" keeps this a valid <li> child of the
              ContextMenu <ul> without exposing the label as a menu item. */}
          <li role="presentation" className="px-2 pt-1 pb-0.5">
            <Typography.Text className="menu-caption-text font-medium text-text-dim uppercase tracking-wide leading-4">
              {t(I18nKey.SETTINGS$AVAILABLE_PROFILES)}
            </Typography.Text>
          </li>
          {profileSections.map((section) => (
            <React.Fragment key={section.key}>
              {showSectionHeaders && section.title ? (
                <li role="presentation" className="px-2 pb-0.5 pt-2">
                  <Typography.Text className="menu-caption-text font-medium uppercase leading-4 tracking-wide text-text-dim">
                    {section.title}
                  </Typography.Text>
                </li>
              ) : null}
              {section.items.map(renderProfileOption)}
            </React.Fragment>
          ))}
          {profileQuery.trim() && filteredProfiles.length === 0 && (
            <li role="presentation" className="px-2 py-1.5 text-sm text-muted">
              {t(I18nKey.MODEL_PICKER$NO_RESULTS)}
            </li>
          )}
        </>
      )}
      {readOnlyProfileName && (
        <li className="text-sm" data-testid="chat-input-llm-profile-current">
          <div className="flex flex-col gap-0.5 p-2 leading-5 text-foreground">
            <span className="truncate" title={readOnlyProfileName}>
              {readOnlyProfileName}
            </span>
            {currentProfileModel && (
              <span className="truncate text-xs leading-4 text-muted">
                {formatModelPillLabel(currentProfileModel, freeModels)}
              </span>
            )}
            {isModelUnlisted(currentProfileModel) && <ModelCatalogWarning />}
          </div>
        </li>
      )}
      {onAddProfileToConversation &&
        (showProfileList || readOnlyProfileName) && (
          <Divider inset={dividerInset} />
        )}
      {onAddProfileToConversation && (
        <li className="text-sm">
          <ContextMenuListItem
            testId="chat-input-add-llm-profile-to-conversation"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onClose();
              onAddProfileToConversation();
            }}
          >
            <span className="flex items-center gap-2">
              <Sparkles className="size-4 shrink-0" aria-hidden />
              <span>{t(I18nKey.SETTINGS$ADD_LLM_PROFILE)}</span>
            </span>
          </ContextMenuListItem>
        </li>
      )}
      {onAddExternalApi &&
        !onAddProfileToConversation &&
        (showProfileList || readOnlyProfileName) && (
          <Divider inset={dividerInset} />
        )}
      {onAddExternalApi && (
        <li className="text-sm">
          <ContextMenuListItem
            testId="chat-input-add-external-api"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onClose();
              onAddExternalApi();
            }}
          >
            <span className="flex items-center gap-2">
              <PlugZap className="size-4 shrink-0" aria-hidden />
              <span>{t(I18nKey.EXTERNAL_API$MENU_ITEM)}</span>
            </span>
          </ContextMenuListItem>
        </li>
      )}
      {showSettingsLink &&
        (showProfileList ||
          readOnlyProfileName ||
          onAddProfileToConversation ||
          Boolean(onAddExternalApi)) && <Divider inset={dividerInset} />}
      {showSettingsLink && (
        <li className="text-sm">
          <NavigationLink
            to="/agents"
            onClick={onClose}
            className={cn(
              "flex h-7.5 items-center gap-2 rounded p-2 leading-5 text-foreground hover:bg-interactive-hover transition-colors",
              settingsLinkClassName,
            )}
          >
            <SettingsGearIcon
              width={16}
              height={16}
              className={cn("shrink-0", settingsIconClassName)}
              aria-hidden
            />
            <span>{t(I18nKey.DO_AGENTS$MANAGE)}</span>
          </NavigationLink>
        </li>
      )}
    </>
  );
}

interface ChatInputHomeProfilesMenuContentProps {
  llmProfiles: ReturnType<typeof useChatInputLlmProfileState>["profiles"];
  currentLlmProfileName: string | null;
  currentLlmProfileModel: string | null;
  selectLlmProfile: (profileName: string) => void;
  onAddExternalApi?: () => void;
  onClose: () => void;
}

function profileInitials(name: string): string {
  const words = name.split(/[-_\s]+/).filter(Boolean);
  const initials = words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return initials || name.slice(0, 2).toUpperCase();
}

function ChatInputHomeProfilesMenuContent({
  llmProfiles,
  currentLlmProfileName,
  currentLlmProfileModel,
  selectLlmProfile,
  onAddExternalApi,
  onClose,
}: ChatInputHomeProfilesMenuContentProps) {
  const { t } = useTranslation("openhands");
  const freeModels = useFreeModels();
  const isModelUnlisted = useModelCatalogWarning();
  const {
    profiles: agentProfiles,
    currentProfileId,
    isSwitching: isAgentSwitching,
    selectProfile: selectAgentProfile,
  } = useChatInputProfileState();
  const showSettingsLink = getLockedCloudHost() === null;

  const [homeQuery, setHomeQuery] = React.useState("");
  const filteredAgentProfiles = filterItemsByQuery(
    agentProfiles,
    homeQuery,
    (p) => [p.name],
  );
  const filteredLlmProfiles = filterItemsByQuery(
    llmProfiles,
    homeQuery,
    (p) => [p.name, p.model],
  );
  const showHomeSearch = agentProfiles.length + llmProfiles.length > 6;

  return (
    <>
      <li role="presentation" className="flex flex-col overflow-hidden">
        {showHomeSearch && (
          <div className="border-b border-border-subtle px-2 pb-1 pt-2">
            <ModelPickerSearchInput
              value={homeQuery}
              onChange={setHomeQuery}
              placeholder={t(I18nKey.MODEL_PICKER$SEARCH_MODELS)}
              testId="chat-input-home-profile-search"
            />
          </div>
        )}
        <div className="grid home-profile-picker-width grid-cols-1 overflow-hidden sm:home-profile-picker-columns">
          <div className="flex max-h-80 min-w-0 flex-col gap-1 overflow-y-auto border-b border-border-subtle p-2 sm:border-r sm:border-b-0">
            <Typography.Text className="menu-caption-text px-2 pb-1 font-medium text-text-dim uppercase tracking-wide leading-4">
              {t(I18nKey.CHAT$SWITCH_AGENT_PROFILE)}
            </Typography.Text>
            {filteredAgentProfiles.map((profile) => {
              const isCurrent =
                profile.id != null && profile.id === currentProfileId;
              return (
                <button
                  key={profile.id ?? profile.name}
                  type="button"
                  data-testid={`chat-input-home-agent-profile-option-${profile.name}`}
                  disabled={isAgentSwitching}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (!isCurrent) selectAgentProfile(profile);
                    onClose();
                  }}
                  className={cn(
                    "flex min-w-0 items-center gap-2 rounded p-2 text-left text-foreground hover:bg-interactive-hover disabled:opacity-50",
                    isCurrent && "bg-interactive-hover",
                  )}
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded bg-interactive-hover home-agent-initials-text font-semibold text-text-dim">
                    {profileInitials(profile.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm leading-5">
                    {profile.name}
                  </span>
                  {isCurrent && (
                    <CheckIcon
                      width={14}
                      height={14}
                      className="shrink-0"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex max-h-80 min-w-0 flex-col gap-1 overflow-y-auto p-2">
            <div className="flex items-center gap-2 px-2 pb-1">
              <Typography.Text className="menu-caption-text font-medium text-text-dim uppercase tracking-wide leading-4">
                {t(I18nKey.SETTINGS$AGENT_PROFILE_LLM_LABEL)}
              </Typography.Text>
              <span className="rounded bg-interactive-hover px-1.5 py-0.5 text-xs text-text-dim">
                {llmProfiles.length}
              </span>
            </div>
            {filteredLlmProfiles.map((profile) => {
              const isCurrent = profile.name === currentLlmProfileName;
              const displayModel = formatModelPillLabel(
                profile.model,
                freeModels,
              );
              return (
                <button
                  key={profile.name}
                  type="button"
                  data-testid={`chat-input-llm-profile-option-${profile.name}`}
                  onClick={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    if (!isCurrent) selectLlmProfile(profile.name);
                    onClose();
                  }}
                  className={cn(
                    "flex min-w-0 flex-col gap-0.5 rounded p-2 text-left text-foreground hover:bg-interactive-hover",
                    isCurrent && "bg-interactive-hover",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm leading-5">
                      {profile.name}
                    </span>
                    {isCurrent && (
                      <CheckIcon
                        width={14}
                        height={14}
                        className="shrink-0"
                        aria-hidden
                      />
                    )}
                  </span>
                  {displayModel && (
                    <span className="truncate text-xs leading-4 text-muted">
                      {displayModel}
                    </span>
                  )}
                  {isModelUnlisted(profile.model) && <ModelCatalogWarning />}
                </button>
              );
            })}
            {llmProfiles.length === 0 && currentLlmProfileName && (
              <div
                className="flex flex-col gap-0.5 p-2 text-foreground"
                data-testid="chat-input-llm-profile-current"
              >
                <span className="truncate text-sm leading-5">
                  {currentLlmProfileName}
                </span>
                {currentLlmProfileModel && (
                  <span className="truncate text-xs leading-4 text-muted">
                    {formatModelPillLabel(currentLlmProfileModel, freeModels)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </li>
      {onAddExternalApi && (
        <>
          <Divider />
          <li className="text-sm">
            <ContextMenuListItem
              testId="chat-input-add-external-api"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onClose();
                onAddExternalApi();
              }}
            >
              <span className="flex items-center gap-2">
                <PlugZap className="size-4 shrink-0" aria-hidden />
                <span>{t(I18nKey.EXTERNAL_API$MENU_ITEM)}</span>
              </span>
            </ContextMenuListItem>
          </li>
        </>
      )}
      {showSettingsLink && (
        <>
          <Divider />
          <li className="text-sm">
            <NavigationLink
              to="/agents"
              onClick={onClose}
              className="flex h-9 items-center gap-2 rounded p-2 leading-5 text-foreground hover:bg-interactive-hover transition-colors"
            >
              <SettingsGearIcon width={16} height={16} aria-hidden />
              <span>{t(I18nKey.DO_AGENTS$MANAGE)}</span>
            </NavigationLink>
          </li>
        </>
      )}
    </>
  );
}

interface ChatInputLlmProfilePickerProps {
  onAddProfileToConversation?: () => void;
}

export function ChatInputLlmProfilePicker({
  onAddProfileToConversation,
}: ChatInputLlmProfilePickerProps = {}) {
  const { t } = useTranslation("openhands");
  const { conversationId } = useOptionalConversationId();
  const llmProfileState = useChatInputLlmProfileState();
  const {
    profiles,
    currentProfileName,
    currentProfileModel,
    isLoading,
    isSwitching,
    selectProfile,
  } = llmProfileState;
  const agentProfileState = useChatInputProfileState();
  const isModelUnlisted = useModelCatalogWarning();
  const [isPopoverOpen, setIsPopoverOpen] = React.useState(false);
  const [isExternalApiOpen, setIsExternalApiOpen] = React.useState(false);
  const openExternalApiModal = React.useCallback(() => {
    setIsPopoverOpen(false);
    setIsExternalApiOpen(true);
  }, []);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [popoverMaxHeight, setPopoverMaxHeight] = React.useState<number>();
  const popoverRef = useClickOutsideElement<HTMLUListElement>(
    () => setIsPopoverOpen(false),
    triggerRef,
  );
  useCloseOnEscape(isPopoverOpen, () => setIsPopoverOpen(false), triggerRef);

  React.useLayoutEffect(() => {
    if (!isPopoverOpen) return undefined;
    const measureAvailableSpace = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      // Leave room for the menu margin and an 8px viewport gutter.
      setPopoverMaxHeight(
        Math.max(
          0,
          Math.min(
            window.innerHeight * 0.6,
            trigger.getBoundingClientRect().top - 16,
          ),
        ),
      );
    };
    measureAvailableSpace();
    window.addEventListener("resize", measureAvailableSpace);
    window.addEventListener("scroll", measureAvailableSpace, true);
    return () => {
      window.removeEventListener("resize", measureAvailableSpace);
      window.removeEventListener("scroll", measureAvailableSpace, true);
    };
  }, [isPopoverOpen]);

  // No LLM profiles yet (or the agent-server lacks the surface): stay out of
  // the way unless this conversation can add profiles through its router.
  if (isLoading || (profiles.length === 0 && !onAddProfileToConversation)) {
    return null;
  }

  const label = currentProfileName ?? t(I18nKey.LLM$SELECT_MODEL_PLACEHOLDER);
  const isHomePicker =
    agentProfileState.isAvailable &&
    !conversationId &&
    !onAddProfileToConversation;
  const currentAgentProfileName = isHomePicker
    ? agentProfileState.currentProfileName
    : null;

  return (
    <div className="relative min-w-0">
      <button
        ref={triggerRef}
        type="button"
        className={cn(chatInputPillButtonClassName, "max-w-50")}
        title={currentProfileName ?? undefined}
        data-testid="chat-input-llm-profile"
        aria-expanded={isPopoverOpen}
        aria-haspopup="dialog"
        // Disabled mid-switch so re-opening can't fire a second /switch_profile.
        disabled={isSwitching}
        aria-busy={isSwitching}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setIsPopoverOpen((open) => !open);
        }}
      >
        {isHomePicker && (
          <span
            data-testid="chat-input-home-agent-icon"
            className="flex size-4 shrink-0 items-center justify-center rounded bg-interactive-hover text-4xs font-semibold text-text-dim"
            aria-hidden
          >
            {currentAgentProfileName ? (
              profileInitials(currentAgentProfileName)
            ) : (
              <RobotIcon width={12} height={12} />
            )}
          </span>
        )}
        <span className="truncate">{truncateLabel(label)}</span>
        {isModelUnlisted(currentProfileModel) && (
          <ModelCatalogWarning compact />
        )}
        <ComboboxCaretInline isOpen={isPopoverOpen} />
      </button>

      {isPopoverOpen && (
        <ContextMenu
          ref={popoverRef}
          testId="chat-input-llm-profile-popover"
          style={
            {
              "--llm-profile-menu-max-height":
                popoverMaxHeight === undefined
                  ? undefined
                  : `${popoverMaxHeight}px`,
            } as React.CSSProperties
          }
          position="top"
          alignment="left"
          spacing="none"
          className={cn(
            "z-60 mb-2 min-w-50",
            isHomePicker
              ? "home-profile-picker-viewport overflow-hidden"
              : "max-w-80 llm-profile-menu-height overflow-y-auto",
          )}
        >
          {isHomePicker ? (
            <ChatInputHomeProfilesMenuContent
              llmProfiles={profiles}
              currentLlmProfileName={currentProfileName}
              currentLlmProfileModel={currentProfileModel}
              selectLlmProfile={selectProfile}
              onAddExternalApi={openExternalApiModal}
              onClose={() => setIsPopoverOpen(false)}
            />
          ) : (
            <ChatInputLlmProfileMenuContent
              onClose={() => setIsPopoverOpen(false)}
              onAddProfileToConversation={onAddProfileToConversation}
              onAddExternalApi={openExternalApiModal}
            />
          )}
        </ContextMenu>
      )}

      <ExternalApiModal
        isOpen={isExternalApiOpen}
        onClose={() => setIsExternalApiOpen(false)}
        onCreated={selectProfile}
      />
    </div>
  );
}
