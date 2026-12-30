/**
 * Browser-local memory for PANUPHAN AI on the web.
 *
 * One entry per note, in the same plain-markdown shape the agent-side
 * memory uses (`MEMORY.md` for pinned notes, one daily section per day),
 * so an export drops straight into an agent workspace (`~/cow`) and an
 * exported daily file imports back unchanged. The agent-side store in
 * `agent/memory/service.py` is the canonical one when an agent is
 * connected; this store is what the standalone/Vercel web app owns,
 * persisted in `localStorage` under a single versioned key with this
 * module as its only writer. Pure logic only — DOM/storage access is
 * injected, which keeps every rule here unit-testable without a browser.
 */

import { randomUUID } from "#/utils/random-uuid";

export interface MemoryEntry {
  id: string;
  text: string;
  /** Pinned entries export to MEMORY.md; unpinned ones to their daily file. */
  pinned: boolean;
  /** Local calendar day the note belongs to, `YYYY-MM-DD`. */
  date: string;
  /** Local wall-clock time of the note, `HH:MM`. */
  time: string;
  createdAt: number;
}

export interface MemorySearchHit {
  entry: MemoryEntry;
  score: number;
  snippet: string;
}

export interface MemoryStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AddMemoryOptions {
  pinned?: boolean;
  now?: Date;
  id?: string;
}

export interface ImportMemoryOptions {
  /** Force every imported note pinned/unpinned; default follows the file. */
  pinned?: boolean;
  now?: Date;
}

export const MEMORY_STORAGE_KEY = "panuphan-memory-v1";
export const MAX_MEMORY_TEXT_CHARS = 4000;

const SCHEMA_VERSION = 1;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

/** Collapse any whitespace run so a note is always a single markdown bullet. */
export function normalizeMemoryText(text: unknown): string {
  if (typeof text !== "string") return "";
  return text.split(/\s+/).filter(Boolean).join(" ");
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function memoryDateOf(now: Date): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

export function memoryTimeOf(now: Date): string {
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

function newEntryId(createdAt: number): string {
  return `${createdAt.toString(36)}-${randomUUID()}`;
}

function isValidEntry(value: unknown): value is MemoryEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    entry.id.length > 0 &&
    typeof entry.text === "string" &&
    entry.text.length > 0 &&
    typeof entry.date === "string" &&
    DATE_RE.test(entry.date) &&
    typeof entry.time === "string" &&
    (TIME_RE.test(entry.time) || entry.time === "") &&
    typeof entry.createdAt === "number" &&
    Number.isFinite(entry.createdAt)
  );
}

/**
 * Parse a stored payload into entries. Corrupt or foreign shapes yield
 * an empty list rather than throwing — the store must always open, and
 * the next successful write replaces whatever was there with valid data.
 */
export function parseMemoryState(raw: string | null): MemoryEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed)
      ? parsed
      : (parsed as { entries?: unknown })?.entries;
    if (!Array.isArray(list)) return [];
    return list
      .filter(isValidEntry)
      .map((entry) => ({ ...entry, pinned: entry.pinned === true }));
  } catch {
    return [];
  }
}

export function serializeMemoryState(entries: MemoryEntry[]): string {
  return JSON.stringify({ version: SCHEMA_VERSION, entries });
}

function snippetOf(text: string, phrase: string, terms: string[]): string {
  const lowered = text.toLowerCase();
  let idx = phrase ? lowered.indexOf(phrase) : -1;
  if (idx < 0) {
    for (const term of terms) {
      idx = lowered.indexOf(term);
      if (idx >= 0) break;
    }
  }
  if (idx < 0) idx = 0;
  const start = Math.max(0, idx - 80);
  const end = Math.min(text.length, idx + 160);
  let snippet = text.slice(start, end);
  if (start > 0) snippet = `…${snippet}`;
  if (end < text.length) snippet = `${snippet}…`;
  return snippet;
}

/**
 * Ranked full-text search over entries: the whole phrase counts triple,
 * each term counts its occurrences (capped per entry), pinned notes get a
 * small boost. Substring matching throughout, so Thai/CJK queries work
 * without any word segmentation.
 */
export function searchEntries(
  entries: MemoryEntry[],
  query: string,
): MemorySearchHit[] {
  const phrase = query.trim().toLowerCase();
  if (!phrase) return [];
  const terms = phrase.split(/\s+/).filter(Boolean);
  const hits: MemorySearchHit[] = [];
  for (const entry of entries) {
    const lowered = entry.text.toLowerCase();
    let score = phrase ? 3 * countOccurrences(lowered, phrase) : 0;
    for (const term of terms) {
      score += Math.min(countOccurrences(lowered, term), 20);
    }
    if (score <= 0) continue;
    if (entry.pinned) score += 2;
    hits.push({ entry, score, snippet: snippetOf(entry.text, phrase, terms) });
  }
  hits.sort(
    (a, b) => b.score - a.score || b.entry.createdAt - a.entry.createdAt,
  );
  return hits;
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx >= 0) {
    count += 1;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

/**
 * Render the whole store as markdown in the agent workspace layout:
 * pinned notes under `# MEMORY.md`, then one `# YYYY-MM-DD` daily
 * section per day. Deterministic (oldest first per section) so exports
 * diff cleanly and round-trip through {@link parseMemoryMarkdown}.
 */
export function entriesToMarkdown(entries: MemoryEntry[]): string {
  const byCreatedAt = (a: MemoryEntry, b: MemoryEntry) =>
    a.createdAt - b.createdAt;
  const pinned = entries.filter((e) => e.pinned).sort(byCreatedAt);
  const daily = new Map<string, MemoryEntry[]>();
  for (const entry of entries.filter((e) => !e.pinned)) {
    const group = daily.get(entry.date) ?? [];
    group.push(entry);
    daily.set(entry.date, group);
  }

  const lines: string[] = ["# MEMORY.md - Long-term memory", ""];
  if (pinned.length > 0) {
    lines.push("## Pinned", "");
    for (const entry of pinned) {
      lines.push(`- [${entry.date} ${entry.time}] ${entry.text}`);
    }
    lines.push("");
  }
  for (const date of [...daily.keys()].sort()) {
    lines.push(`# ${date}`, "");
    for (const entry of daily.get(date)!.sort(byCreatedAt)) {
      lines.push(`- [${entry.time}] ${entry.text}`);
    }
    lines.push("");
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

export interface ParsedMemoryNote {
  text: string;
  pinned: boolean;
  date: string;
  time: string;
}

/**
 * Parse agent-workspace markdown (`MEMORY.md` / daily files) back into
 * notes. Bullet lines are taken; headers set the current day (and the
 * pinned section); everything else is ignored, so hand-written files
 * import as gracefully as exports do.
 */
export function parseMemoryMarkdown(
  markdown: string,
  options: ImportMemoryOptions = {},
): ParsedMemoryNote[] {
  const now = options.now ?? new Date();
  const fallbackDate = memoryDateOf(now);
  const fallbackTime = memoryTimeOf(now);
  let currentDate = "";
  let sectionPinned = false;
  const notes: ParsedMemoryNote[] = [];

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    const dayHeader = /^#\s+(\d{4}-\d{2}-\d{2})\s*$/.exec(line);
    if (dayHeader) {
      currentDate = dayHeader[1];
      sectionPinned = false;
      continue;
    }
    if (/^#{1,6}\s+/.test(line)) {
      if (/memory\.md/i.test(line)) sectionPinned = true;
      if (/^##\s+pinned/i.test(line)) sectionPinned = true;
      continue;
    }
    if (!line.startsWith("-")) continue;

    let rest = line.slice(1).trim();
    let date = currentDate;
    let time = "";
    const bracket = /^\[([^\]]*)\]\s*(.*)$/.exec(rest);
    if (bracket) {
      for (const token of bracket[1].split(/\s+/)) {
        if (DATE_RE.test(token)) date = token;
        if (TIME_RE.test(token)) time = token;
      }
      rest = bracket[2];
    }
    const text = normalizeMemoryText(rest);
    if (!text) continue;
    notes.push({
      text,
      pinned: options.pinned ?? sectionPinned,
      date: date || fallbackDate,
      time: time || fallbackTime,
    });
  }
  return notes;
}

/** The single owner of the browser memory: load once, mutate, persist. */
export class MemoryStore {
  private entries: MemoryEntry[];

  constructor(
    private readonly storage: MemoryStorageAdapter,
    private readonly storageKey: string = MEMORY_STORAGE_KEY,
  ) {
    this.entries = parseMemoryState(storage.getItem(storageKey));
  }

  list(): MemoryEntry[] {
    return [...this.entries];
  }

  /** Returns the new entry, or null when the text is empty after cleanup. */
  add(text: string, options: AddMemoryOptions = {}): MemoryEntry | null {
    const normalized = normalizeMemoryText(text);
    if (!normalized || normalized.length > MAX_MEMORY_TEXT_CHARS) return null;
    const now = options.now ?? new Date();
    const entry: MemoryEntry = {
      id: options.id ?? newEntryId(now.getTime()),
      text: normalized,
      pinned: options.pinned ?? false,
      date: memoryDateOf(now),
      time: memoryTimeOf(now),
      createdAt: now.getTime(),
    };
    this.entries = [...this.entries, entry];
    this.persist();
    return entry;
  }

  update(id: string, text: string): MemoryEntry | null {
    const normalized = normalizeMemoryText(text);
    if (!normalized || normalized.length > MAX_MEMORY_TEXT_CHARS) return null;
    let updated: MemoryEntry | null = null;
    this.entries = this.entries.map((entry) => {
      if (entry.id !== id) return entry;
      updated = { ...entry, text: normalized };
      return updated;
    });
    if (updated) this.persist();
    return updated;
  }

  remove(id: string): boolean {
    const before = this.entries.length;
    this.entries = this.entries.filter((entry) => entry.id !== id);
    if (this.entries.length === before) return false;
    this.persist();
    return true;
  }

  search(query: string): MemorySearchHit[] {
    return searchEntries(this.entries, query);
  }

  exportMarkdown(): string {
    return entriesToMarkdown(this.entries);
  }

  /** Import markdown notes; returns how many were added. */
  importMarkdown(markdown: string, options: ImportMemoryOptions = {}): number {
    const now = options.now ?? new Date();
    const notes = parseMemoryMarkdown(markdown, options);
    const base = now.getTime();
    notes.forEach((note, index) => {
      this.entries = [
        ...this.entries,
        {
          id: newEntryId(base + index),
          text: note.text,
          pinned: note.pinned,
          date: note.date,
          time: note.time,
          createdAt: base + index,
        },
      ];
    });
    if (notes.length > 0) this.persist();
    return notes.length;
  }

  private persist(): void {
    try {
      this.storage.setItem(this.storageKey, serializeMemoryState(this.entries));
    } catch {
      /* quota/serialization failure: keep the in-memory copy (same policy
         as the other browser stores in this codebase). */
    }
  }
}
