import { describe, expect, it } from "vitest";
import { createSearchIndex, excerpt, highlight, search, searchIndex } from "../search";
import type { Entry, UndatedEntry } from "../types";

const entry = (over: Partial<Entry> & { id: string; title: string; start: string }): Entry => ({
  tab: "Walking Seasons",
  end: over.start,
  approximate: false,
  rawDate: over.start,
  fields: [{ label: "Name", value: over.title }],
  ...over,
});

const entries: Entry[] = [
  entry({ id: "a", title: "Banff hike", start: "2023-06-10", people: ["Ali", "Sarim"], fields: [{ label: "Name", value: "Banff hike" }, { label: "Notes", value: "Rained the whole way up" }] }),
  entry({ id: "b", title: "Calculus II", start: "2021-09-01", tab: "Uni", category: "Math", fields: [{ label: "Name", value: "Calculus II" }, { label: "Category", value: "Math" }] }),
  entry({ id: "c", title: "Café run", start: "2024-01-02" }),
];
const undated: UndatedEntry[] = [{ tab: "Uni", title: "Mystery course", rawDate: "", fields: [{ label: "Name", value: "Mystery course" }] }];

const titles = (q: string) => search(entries, undated, q).map((h) => h.entry.title);

describe("search", () => {
  it("returns nothing for a blank query", () => {
    expect(search(entries, undated, "   ")).toEqual([]);
  });
  it("matches titles across all years, newest first", () => {
    expect(titles("a")).toEqual(["Café run", "Banff hike", "Calculus II"]);
  });
  it("matches people and reports the field", () => {
    const [hit] = search(entries, undated, "ali");
    expect(hit.entry.title).toBe("Banff hike");
    expect(hit.match).toEqual({ label: "People", value: "Ali, Sarim" });
  });
  it("matches notes and category columns", () => {
    expect(titles("rained")).toEqual(["Banff hike"]);
    expect(titles("math")).toEqual(["Calculus II"]);
  });
  it("treats the tab name as a category and includes undated rows", () => {
    expect(titles("uni")).toEqual(["Calculus II", "Mystery course"]);
  });
  it("requires every word, in any field", () => {
    expect(titles("banff sarim")).toEqual(["Banff hike"]);
    expect(titles("banff math")).toEqual([]);
  });
  it("ignores case and accents", () => {
    expect(titles("CAFE")).toEqual(["Café run"]);
  });
  it("leaves match undefined when only the title matched", () => {
    expect(search(entries, undated, "banff")[0].match).toBeUndefined();
  });
  it("produces the same results via a precomputed search index", () => {
    const index = createSearchIndex(entries, undated);
    expect(searchIndex(index, "banff sarim")).toEqual(search(entries, undated, "banff sarim"));
    expect(searchIndex(index, "CAFE")).toEqual(search(entries, undated, "CAFE"));
    expect(searchIndex(index, "uni")).toEqual(search(entries, undated, "uni"));
  });
});

describe("highlight", () => {
  it("marks matched parts case-insensitively", () => {
    expect(highlight("Banff hike", ["hik"])).toEqual([
      { text: "Banff ", hit: false },
      { text: "hik", hit: true },
      { text: "e", hit: false },
    ]);
  });
  it("escapes regex characters", () => {
    expect(highlight("C++ (intro)", ["c++"])[0]).toEqual({ text: "C++", hit: true });
  });
});

describe("excerpt", () => {
  it("keeps short values whole", () => {
    expect(excerpt("short note", ["note"])).toBe("short note");
  });
  it("windows long values around the match", () => {
    const long = `${"x".repeat(200)} needle ${"y".repeat(200)}`;
    const out = excerpt(long, ["needle"], 10);
    expect(out.startsWith("…")).toBe(true);
    expect(out.endsWith("…")).toBe(true);
    expect(out).toContain("needle");
  });
});
