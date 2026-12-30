/**
 * Shared helpers for the Arena-style model pickers (settings selector and
 * chat composer menus): case-insensitive search filtering, grouping by
 * provider display title, and provider avatar initials.
 */

export interface ModelPickerSection<T> {
  key: string;
  /** Section header to render, or null for the ungrouped (default) section. */
  title: string | null;
  items: T[];
}

/**
 * Group items by a display title (usually the provider name), preserving
 * first-appearance order of both sections and items. Items whose title is
 * null land in a single ungrouped section.
 */
export function groupItemsByTitle<T>(
  items: readonly T[],
  getTitle: (item: T) => string | null,
): ModelPickerSection<T>[] {
  const sections: ModelPickerSection<T>[] = [];
  const byKey = new Map<string, ModelPickerSection<T>>();
  for (const item of items) {
    const title = getTitle(item);
    const key = title ?? "__default";
    let section = byKey.get(key);
    if (!section) {
      section = { key, title, items: [] };
      byKey.set(key, section);
      sections.push(section);
    }
    section.items.push(item);
  }
  return sections;
}

/** Keep items where any of `getTexts(item)` contains the query (case-insensitive). */
export function filterItemsByQuery<T>(
  items: readonly T[],
  query: string,
  getTexts: (item: T) => Array<string | null | undefined>,
): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...items];
  return items.filter((item) =>
    getTexts(item).some((text) => text?.toLowerCase().includes(normalized)),
  );
}

/** Provider prefix of a `provider/model` id, or null when the id has none. */
export function providerPrefixOf(id: string): string | null {
  const index = id.indexOf("/");
  if (index <= 0) return null;
  return id.slice(0, index);
}

/** Up-to-two-letter avatar initials for a provider display name. */
export function providerInitials(displayName: string): string {
  const words = displayName.split(/[-_\s]+/).filter(Boolean);
  const initials = words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return initials || displayName.slice(0, 2).toUpperCase();
}
