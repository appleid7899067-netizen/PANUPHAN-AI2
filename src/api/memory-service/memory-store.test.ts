import { describe, expect, it } from "vitest";
import {
  MEMORY_STORAGE_KEY,
  MemoryStore,
  entriesToMarkdown,
  normalizeMemoryText,
  parseMemoryMarkdown,
  parseMemoryState,
  searchEntries,
  type MemoryEntry,
  type MemoryStorageAdapter,
} from "./memory-store";

function mapStorage(initial?: Record<string, string>): MemoryStorageAdapter & {
  data: Map<string, string>;
} {
  const data = new Map(Object.entries(initial ?? {}));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const at = (iso: string) => new Date(iso);

describe("normalizeMemoryText", () => {
  it("collapses whitespace and rejects non-strings", () => {
    expect(normalizeMemoryText("  จำไว้ว่า\nชอบ  กาแฟ ")).toBe("จำไว้ว่า ชอบ กาแฟ");
    expect(normalizeMemoryText(42)).toBe("");
    expect(normalizeMemoryText("   ")).toBe("");
  });
});

describe("MemoryStore.add", () => {
  it("persists entries so a fresh store reloads them", () => {
    const storage = mapStorage();
    const store = new MemoryStore(storage);
    store.add("  ชอบใช้  tailwind ", {
      pinned: true,
      now: at("2026-12-30T09:15:00"),
      id: "a",
    });
    expect(storage.data.has(MEMORY_STORAGE_KEY)).toBe(true);

    const reloaded = new MemoryStore(storage);
    expect(reloaded.list()).toEqual([
      {
        id: "a",
        text: "ชอบใช้ tailwind",
        pinned: true,
        date: "2026-12-30",
        time: "09:15",
        createdAt: at("2026-12-30T09:15:00").getTime(),
      },
    ]);
  });

  it("refuses empty and over-long notes without persisting", () => {
    const storage = mapStorage();
    const store = new MemoryStore(storage);
    expect(store.add("   ")).toBeNull();
    expect(store.add("x".repeat(4001))).toBeNull();
    expect(store.list()).toEqual([]);
    expect(storage.data.has(MEMORY_STORAGE_KEY)).toBe(false);
  });
});

describe("MemoryStore update/remove", () => {
  it("edits and deletes only the targeted entry", () => {
    const store = new MemoryStore(mapStorage());
    const first = store.add("one", { now: at("2026-12-30T08:00:00") })!;
    const second = store.add("two", { now: at("2026-12-30T08:01:00") })!;

    expect(store.update(first.id, " one! ")?.text).toBe("one!");
    expect(store.update("missing", "nope")).toBeNull();
    expect(store.list().map((e) => e.text)).toEqual(["one!", "two"]);

    expect(store.remove(second.id)).toBe(true);
    expect(store.remove(second.id)).toBe(false);
    expect(store.list().map((e) => e.id)).toEqual([first.id]);
  });
});

describe("searchEntries", () => {
  const entries: MemoryEntry[] = [
    {
      id: "1",
      text: "กาแฟร้านโปรดอยู่ปากซอย กาแฟแก้วนี้เด็ด",
      pinned: false,
      date: "2026-12-20",
      time: "08:00",
      createdAt: 1,
    },
    {
      id: "2",
      text: "วันนี้ดื่มกาแฟครั้งเดียว",
      pinned: false,
      date: "2026-12-21",
      time: "09:00",
      createdAt: 2,
    },
    {
      id: "3",
      text: "ไม่มีคำนี้เลย",
      pinned: true,
      date: "2026-12-21",
      time: "09:30",
      createdAt: 3,
    },
  ];

  it("ranks repeated phrase matches first and matches Thai substrings", () => {
    const hits = searchEntries(entries, "กาแฟ");
    expect(hits.map((h) => h.entry.id)).toEqual(["1", "2"]);
    expect(hits[0].snippet).toContain("กาแฟ");
    expect(hits[0].score).toBeGreaterThan(hits[1].score);
  });

  it("returns nothing for an empty query", () => {
    expect(searchEntries(entries, "  ")).toEqual([]);
    expect(searchEntries(entries, "ชาเย็น")).toEqual([]);
  });
});

describe("markdown export/import", () => {
  it("exports MEMORY.md layout deterministically", () => {
    const entries: MemoryEntry[] = [
      {
        id: "d2",
        text: "daily two",
        pinned: false,
        date: "2026-12-21",
        time: "10:00",
        createdAt: 3,
      },
      {
        id: "p1",
        text: "pinned one",
        pinned: true,
        date: "2026-12-20",
        time: "09:00",
        createdAt: 1,
      },
      {
        id: "d1",
        text: "daily one",
        pinned: false,
        date: "2026-12-20",
        time: "08:00",
        createdAt: 2,
      },
    ];
    expect(entriesToMarkdown(entries)).toBe(
      [
        "# MEMORY.md - Long-term memory",
        "",
        "## Pinned",
        "",
        "- [2026-12-20 09:00] pinned one",
        "",
        "# 2026-12-20",
        "",
        "- [08:00] daily one",
        "",
        "# 2026-12-21",
        "",
        "- [10:00] daily two",
      ].join("\n") + "\n",
    );
  });

  it("round-trips export back through the markdown parser", () => {
    const store = new MemoryStore(mapStorage());
    const markdown = entriesToMarkdown([
      {
        id: "p",
        text: "keep this always",
        pinned: true,
        date: "2026-12-20",
        time: "09:00",
        createdAt: 1,
      },
      {
        id: "d",
        text: "daily note",
        pinned: false,
        date: "2026-12-21",
        time: "10:30",
        createdAt: 2,
      },
    ]);
    expect(
      store.importMarkdown(markdown, { now: at("2026-12-30T00:00:00") }),
    ).toBe(2);
    expect(
      store.list().map(({ text, pinned, date, time }) => ({
        text,
        pinned,
        date,
        time,
      })),
    ).toEqual([
      {
        text: "keep this always",
        pinned: true,
        date: "2026-12-20",
        time: "09:00",
      },
      { text: "daily note", pinned: false, date: "2026-12-21", time: "10:30" },
    ]);
  });

  it("imports hand-written daily files, ignoring non-bullet lines", () => {
    const notes = parseMemoryMarkdown(
      "# 2026-12-01\n\nSome paragraph.\n\n- [07:45] morning note\n- plain bullet\n",
      { now: at("2026-12-30T12:00:00") },
    );
    expect(notes).toEqual([
      {
        text: "morning note",
        pinned: false,
        date: "2026-12-01",
        time: "07:45",
      },
      {
        text: "plain bullet",
        pinned: false,
        date: "2026-12-01",
        time: "12:00",
      },
    ]);
  });
});

describe("parseMemoryState", () => {
  it("tolerates corrupt storage and filters malformed entries", () => {
    expect(parseMemoryState("{not json")).toEqual([]);
    expect(parseMemoryState(null)).toEqual([]);
    const raw = JSON.stringify({
      version: 1,
      entries: [
        {
          id: "ok",
          text: "fine",
          pinned: true,
          date: "2026-12-30",
          time: "10:00",
          createdAt: 5,
        },
        {
          id: "",
          text: "bad id",
          date: "2026-12-30",
          time: "10:00",
          createdAt: 6,
        },
        {
          id: "bad-date",
          text: "x",
          date: "30/12/2026",
          time: "10:00",
          createdAt: 7,
        },
        "garbage",
      ],
    });
    expect(parseMemoryState(raw).map((e) => e.id)).toEqual(["ok"]);
  });
});
