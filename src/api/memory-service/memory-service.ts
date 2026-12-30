/**
 * Web memory service: the browser-local counterpart of the agent-side
 * `MemoryService` (`agent/memory/service.py`).
 *
 * The agent service owns the canonical files in an agent workspace
 * (`MEMORY.md` + `memory/YYYY-MM-DD.md` under `~/cow`) and is reachable
 * from the cloud/cow protocols. The standalone web app has no agent
 * attached, so it keeps the same-shaped notes in this browser via
 * {@link MemoryStore} (localStorage, one versioned key). Export produces
 * a real `MEMORY.md` layout that drops into a workspace unchanged, and
 * import reads that layout back — the two stores stay interchangeable.
 */
import {
  MemoryStore,
  type MemoryEntry,
  type MemorySearchHit,
  type MemoryStorageAdapter,
} from "./memory-store";

export type { MemoryEntry, MemorySearchHit };

const browserStorage: MemoryStorageAdapter = {
  getItem(key) {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      /* ignore quota / serialization errors */
    }
  },
};

let defaultStore: MemoryStore | null = null;

function store(): MemoryStore {
  defaultStore ??= new MemoryStore(browserStorage);
  return defaultStore;
}

/** Test-only: drop the cached store so the next call re-reads storage. */
export function __resetMemoryServiceForTests(): void {
  defaultStore = null;
}

class MemoryService {
  static listEntries(): MemoryEntry[] {
    return store().list();
  }

  /** Add a note (daily by default, pinned when `pinned` is set). */
  static remember(text: string, pinned = false): MemoryEntry | null {
    return store().add(text, { pinned });
  }

  static updateEntry(id: string, text: string): MemoryEntry | null {
    return store().update(id, text);
  }

  static deleteEntry(id: string): boolean {
    return store().remove(id);
  }

  static search(query: string): MemorySearchHit[] {
    return store().search(query);
  }

  /** The whole store as agent-workspace markdown (`MEMORY.md` layout). */
  static exportMarkdown(): string {
    return store().exportMarkdown();
  }

  /** Import agent-workspace markdown; returns how many notes were added. */
  static importMarkdown(markdown: string): number {
    return store().importMarkdown(markdown);
  }
}

export default MemoryService;
