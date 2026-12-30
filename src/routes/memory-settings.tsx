import React, { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import MemoryService, {
  type MemoryEntry,
} from "#/api/memory-service/memory-service";
import {
  MAX_MEMORY_TEXT_CHARS,
  searchEntries,
} from "#/api/memory-service/memory-store";
import { BrandButton } from "#/components/features/settings/brand-button";
import { SettingsInput } from "#/components/features/settings/settings-input";
import { ConfirmationModal } from "#/components/shared/modals/confirmation-modal";
import { I18nKey } from "#/i18n/declaration";
import { extensionModuleEmptyStateClassName } from "#/utils/extension-module-card-classes";
import { formControlMultilineFieldClassName } from "#/utils/form-control-classes";

/** Display label for pinned entries: the workspace file they export to. */
const PINNED_FILE_LABEL = "MEMORY.md";

/**
 * The web memory: notes PANUPHAN keeps for later conversations.
 * Pinned notes export to `MEMORY.md`; the rest land in per-day sections,
 * mirroring the agent workspace layout (see `memory-service.ts`).
 */
export function MemorySettingsScreen() {
  const { t } = useTranslation("openhands");
  const [entries, setEntries] = useState<MemoryEntry[]>(() =>
    MemoryService.listEntries(),
  );
  const [draft, setDraft] = useState("");
  const [pinned, setPinned] = useState(false);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = () => setEntries(MemoryService.listEntries());

  const hits = useMemo(() => searchEntries(entries, query), [entries, query]);
  const isSearching = query.trim().length > 0;

  const pinnedEntries = useMemo(
    () =>
      entries
        .filter((entry) => entry.pinned)
        .sort((a, b) => b.createdAt - a.createdAt),
    [entries],
  );
  const dailyGroups = useMemo(() => {
    const groups = new Map<string, MemoryEntry[]>();
    for (const entry of entries.filter((e) => !e.pinned)) {
      const group = groups.get(entry.date) ?? [];
      group.push(entry);
      groups.set(entry.date, group);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, group]) => ({
        date,
        entries: group.sort((a, b) => b.createdAt - a.createdAt),
      }));
  }, [entries]);

  const remember = () => {
    if (!MemoryService.remember(draft, pinned)) return;
    setDraft("");
    setStatus(null);
    refresh();
  };

  const startEditing = (entry: MemoryEntry) => {
    setEditingId(entry.id);
    setEditDraft(entry.text);
  };

  const saveEditing = () => {
    if (!editingId) return;
    if (MemoryService.updateEntry(editingId, editDraft)) refresh();
    setEditingId(null);
  };

  const confirmDelete = () => {
    if (pendingDeleteId) {
      MemoryService.deleteEntry(pendingDeleteId);
      if (editingId === pendingDeleteId) setEditingId(null);
      refresh();
    }
    setPendingDeleteId(null);
  };

  const exportMarkdown = () => {
    const blob = new Blob([MemoryService.exportMarkdown()], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "MEMORY.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  const importFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Local alias keeps the reset out of no-param-reassign's view.
    const input = event.currentTarget;
    input.value = "";
    if (!file) return;
    const count = MemoryService.importMarkdown(await file.text());
    refresh();
    setStatus(t(I18nKey.MEMORY$IMPORT_DONE, { count }));
  };

  const renderEntry = (entry: MemoryEntry, displayText?: string) => {
    if (editingId === entry.id) {
      return (
        <div
          data-testid="memory-entry-editor"
          className="flex flex-col gap-2 px-3 py-2"
        >
          <textarea
            data-testid="memory-entry-textarea"
            className={formControlMultilineFieldClassName}
            rows={3}
            maxLength={MAX_MEMORY_TEXT_CHARS}
            value={editDraft}
            onChange={(event) => setEditDraft(event.target.value)}
          />
          <div className="flex items-center gap-2">
            <BrandButton
              testId="memory-entry-save"
              type="button"
              variant="primary"
              onClick={saveEditing}
              isDisabled={!editDraft.trim()}
            >
              {t(I18nKey.BUTTON$SAVE)}
            </BrandButton>
            <BrandButton
              testId="memory-entry-cancel"
              type="button"
              variant="secondary"
              onClick={() => setEditingId(null)}
            >
              {t(I18nKey.BUTTON$CANCEL)}
            </BrandButton>
          </div>
        </div>
      );
    }
    return (
      <div
        data-testid="memory-entry"
        className="flex items-start justify-between gap-4 px-3 py-2"
      >
        <div className="min-w-0">
          <p className="break-words text-sm text-foreground">
            {displayText ?? entry.text}
          </p>
          <p className="text-xs text-muted">
            {entry.pinned ? PINNED_FILE_LABEL : `${entry.date} ${entry.time}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <BrandButton
            type="button"
            variant="tertiary"
            onClick={() => startEditing(entry)}
            ariaLabel={t(I18nKey.BUTTON$EDIT)}
          >
            {t(I18nKey.BUTTON$EDIT)}
          </BrandButton>
          <BrandButton
            type="button"
            variant="ghost-danger"
            onClick={() => setPendingDeleteId(entry.id)}
            ariaLabel={t(I18nKey.BUTTON$DELETE)}
          >
            {t(I18nKey.BUTTON$DELETE)}
          </BrandButton>
        </div>
      </div>
    );
  };

  const renderEntryList = (
    list: MemoryEntry[],
    displayTextOf?: (entry: MemoryEntry) => string,
  ) => (
    <div className="divide-y divide-border rounded-lg border border-control">
      {list.map((entry) => (
        <React.Fragment key={entry.id}>
          {renderEntry(entry, displayTextOf?.(entry))}
        </React.Fragment>
      ))}
    </div>
  );

  return (
    <div data-testid="memory-settings-screen" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label
          htmlFor="memory-remember-input"
          className="text-sm font-medium text-foreground"
        >
          {t(I18nKey.MEMORY$REMEMBER_LABEL)}
        </label>
        <textarea
          id="memory-remember-input"
          data-testid="memory-remember-input"
          className={formControlMultilineFieldClassName}
          rows={3}
          maxLength={MAX_MEMORY_TEXT_CHARS}
          value={draft}
          placeholder={t(I18nKey.MEMORY$REMEMBER_PLACEHOLDER)}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              remember();
            }
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="size-4"
              data-testid="memory-pin-toggle"
              checked={pinned}
              onChange={(event) => setPinned(event.target.checked)}
            />
            {t(I18nKey.MEMORY$PIN_LABEL)}
          </label>
          <BrandButton
            testId="memory-remember-button"
            type="button"
            variant="primary"
            className="shrink-0 whitespace-nowrap"
            onClick={remember}
            isDisabled={!draft.trim()}
          >
            {t(I18nKey.MEMORY$REMEMBER_BUTTON)}
          </BrandButton>
        </div>
      </div>

      <SettingsInput
        testId="memory-search-input"
        label={t(I18nKey.MEMORY$SEARCH_LABEL)}
        type="text"
        value={query}
        placeholder={t(I18nKey.MEMORY$SEARCH_LABEL)}
        onChange={setQuery}
      />

      {status ? (
        <p data-testid="memory-status" className="text-sm text-muted">
          {status}
        </p>
      ) : null}

      {isSearching ? (
        hits.length > 0 ? (
          renderEntryList(
            hits.map((hit) => hit.entry),
            (entry) =>
              hits.find((hit) => hit.entry.id === entry.id)?.snippet ??
              entry.text,
          )
        ) : (
          <div
            data-testid="memory-no-results"
            className={extensionModuleEmptyStateClassName}
          >
            <p className="text-sm text-muted">{t(I18nKey.MEMORY$NO_RESULTS)}</p>
          </div>
        )
      ) : entries.length === 0 ? (
        <div
          data-testid="memory-empty"
          className={extensionModuleEmptyStateClassName}
        >
          <p className="text-sm text-muted">{t(I18nKey.MEMORY$EMPTY)}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {pinnedEntries.length > 0 && (
            <section>
              <p className="mb-2 text-sm font-medium text-foreground">
                {t(I18nKey.MEMORY$PINNED)}
              </p>
              {renderEntryList(pinnedEntries)}
            </section>
          )}
          {dailyGroups.map((group) => (
            <section key={group.date}>
              <p className="mb-2 text-sm font-medium text-foreground">
                {group.date}
              </p>
              {renderEntryList(group.entries)}
            </section>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <BrandButton
          testId="memory-export-button"
          type="button"
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={exportMarkdown}
        >
          {t(I18nKey.MEMORY$EXPORT_BUTTON)}
        </BrandButton>
        <BrandButton
          testId="memory-import-button"
          type="button"
          variant="secondary"
          className="shrink-0 whitespace-nowrap"
          onClick={() => fileInputRef.current?.click()}
        >
          {t(I18nKey.MEMORY$IMPORT_BUTTON)}
        </BrandButton>
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,text/markdown,text/plain"
          className="hidden"
          data-testid="memory-import-input"
          onChange={importFile}
        />
      </div>

      <p className="text-sm text-muted">{t(I18nKey.MEMORY$STORAGE_NOTE)}</p>

      {pendingDeleteId && (
        <ConfirmationModal
          text={t(I18nKey.MEMORY$DELETE_CONFIRM)}
          onConfirm={confirmDelete}
          onCancel={() => setPendingDeleteId(null)}
          confirmText={t(I18nKey.BUTTON$DELETE)}
          isDestructive
        />
      )}
    </div>
  );
}

export default function MemorySettingsRoute() {
  return <MemorySettingsScreen />;
}
