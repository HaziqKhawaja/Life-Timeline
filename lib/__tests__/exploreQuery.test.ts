import { describe, expect, it } from "vitest";
import { describeTimeline, normalizeDate, parseQueryInput, QueryError, runQuery } from "../explore/query";
import type { Entry, TimelineData } from "../types";

const entry = (over: Partial<Entry> & { id: string; start: string }): Entry => ({
  tab: "Gaming",
  title: over.id,
  end: over.start,
  approximate: false,
  rawDate: over.start,
  fields: [{ label: "Name", value: over.title ?? over.id }],
  ...over,
});

const entries: Entry[] = [
  entry({ id: "g1", start: "2021-12-30", people: ["Sarim K", "Ali"] }),
  entry({ id: "g2", start: "2022-03-05", people: ["Sarim K"], category: "LAN" }),
  entry({ id: "g3", start: "2022-03-20", people: ["Ali"], category: "Online" }),
  entry({ id: "g4", start: "2023-07-01", people: ["Sarim K", "Ali"], category: "LAN", fields: [{ label: "Notes", value: "Mario Kart night" }] }),
  entry({ id: "g5", start: "2024-11-11", people: ["Sarim K"] }),
  entry({ id: "g6", start: "2025-01-02", people: ["Sarim K"] }),
  entry({ id: "w1", tab: "Fitness", start: "2023-04-28", end: "2023-05-03", people: ["Sarim K"] }),
  entry({ id: "u1", tab: "Uni", start: "2022-01-10", end: "2022-04-30" }),
];
const tabs = ["Fitness", "Uni", "Gaming"];

describe("runQuery", () => {
  it("answers 'gaming with Sarim from 2022 to 2024, by year' with loose names", () => {
    const r = runQuery(entries, tabs, { tabs: ["gaming"], people: ["sarim"], from: "2022", to: "2024", groupBy: "year" });
    expect(r.total).toBe(3);
    expect(r.groups.map((g) => [g.key, g.value])).toEqual([
      ["2022", 1],
      ["2023", 1],
      ["2024", 1],
    ]);
    expect(r.entryIds).toEqual(["g5", "g4", "g2"]);
    expect(r.applied).toMatchObject({ tabs: ["Gaming"], people: ["Sarim K"], from: "2022-01-01", to: "2024-12-31" });
    expect(r.notes.join(" ")).toContain('"sarim" matched person: Sarim K');
  });

  it("fills empty months across the asked-for range", () => {
    const r = runQuery(entries, tabs, { tabs: ["Gaming"], from: "2022-02", to: "2022-04", groupBy: "month" });
    expect(r.groups.map((g) => [g.label, g.value])).toEqual([
      ["Feb 2022", 0],
      ["Mar 2022", 2],
      ["Apr 2022", 0],
    ]);
  });

  it("splits by person, limited to the people asked about", () => {
    const r = runQuery(entries, tabs, { tabs: ["Gaming"], people: ["Sarim", "Ali"], from: "2023", to: "2023", groupBy: "year", splitBy: "person" });
    expect(r.splitKeys.sort()).toEqual(["Ali", "Sarim K"]);
    expect(r.groups[0].split).toEqual({ "Sarim K": 1, Ali: 1 });
  });

  it("requires everyone with peopleMatch 'all'", () => {
    const r = runQuery(entries, tabs, { people: ["Sarim", "Ali"], peopleMatch: "all" });
    expect(r.entryIds).toEqual(["g4", "g1"]);
  });

  it("groups by category and tab, largest first", () => {
    const byCat = runQuery(entries, tabs, { tabs: ["Gaming"], groupBy: "category" });
    expect(byCat.groups.map((g) => [g.key, g.value])).toEqual([
      ["Uncategorized", 3],
      ["LAN", 2],
      ["Online", 1],
    ]);
    const byTab = runQuery(entries, tabs, { groupBy: "tab" });
    expect(byTab.groups[0]).toMatchObject({ key: "Gaming", value: 6 });
  });

  it("counts days clipped to the range and spread over months", () => {
    const r = runQuery(entries, tabs, { tabs: ["Fitness"], groupBy: "month", metric: "days" });
    expect(r.total).toBe(6);
    expect(r.groups.map((g) => [g.key, g.value])).toEqual([
      ["2023-04", 3],
      ["2023-05", 3],
    ]);
    const clipped = runQuery(entries, tabs, { tabs: ["Uni"], from: "2022-04-01", metric: "days" });
    expect(clipped.total).toBe(30);
  });

  it("matches free text in any column", () => {
    expect(runQuery(entries, tabs, { text: "mario kart" }).entryIds).toEqual(["g4"]);
  });

  it("includes entries that overlap the range edge", () => {
    expect(runQuery(entries, tabs, { tabs: ["Uni"], from: "2022-04-15" }).matched).toBe(1);
  });

  it("explains unknown names so the agent can retry", () => {
    expect(() => runQuery(entries, tabs, { tabs: ["Chess"] })).toThrow(/No tab matches "Chess". Known tabs include: Fitness, Uni, Gaming/);
    expect(() => runQuery(entries, tabs, { people: ["Zed"] })).toThrow(QueryError);
  });

  it("rejects bad ranges and duplicate dimensions", () => {
    expect(() => runQuery(entries, tabs, { from: "2024", to: "2022" })).toThrow(/after/);
    expect(() => runQuery(entries, tabs, { groupBy: "tab", splitBy: "tab" })).toThrow(QueryError);
    expect(() => runQuery(entries, tabs, { from: "1900", to: "2030", groupBy: "month" })).toThrow(/months/);
  });
});

describe("normalizeDate", () => {
  it("expands partial dates to the range edge", () => {
    expect(normalizeDate("2024", "start")).toBe("2024-01-01");
    expect(normalizeDate("2024-02", "end")).toBe("2024-02-29");
    expect(normalizeDate("2023-7-4", "start")).toBe("2023-07-04");
    expect(() => normalizeDate("last year", "start")).toThrow(QueryError);
    expect(() => normalizeDate("2023-02-30", "end")).toThrow(QueryError);
  });
});

describe("parseQueryInput", () => {
  it("accepts valid input and drops blanks", () => {
    expect(parseQueryInput({ tabs: ["Gaming", " "], groupBy: "year", text: "  " })).toMatchObject({ tabs: ["Gaming"], groupBy: "year", text: undefined });
  });
  it("rejects wrong types and unknown enum values", () => {
    expect(() => parseQueryInput("x")).toThrow(QueryError);
    expect(() => parseQueryInput({ tabs: "Gaming" })).toThrow(/list of strings/);
    expect(() => parseQueryInput({ groupBy: "week" })).toThrow(/groupBy/);
  });
});

describe("describeTimeline", () => {
  it("summarizes tabs, columns, categories and people", () => {
    const data: TimelineData = { tabs, entries, undated: [], semesters: [], subcategories: {} };
    const o = describeTimeline(data);
    const gaming = o.tabs.find((t) => t.name === "Gaming")!;
    expect(gaming).toMatchObject({ entries: 6, firstYear: 2021, lastYear: 2025 });
    expect(gaming.categories[0]).toEqual({ name: "LAN", entries: 2 });
    expect(o.people[0]).toEqual({ name: "Sarim K", entries: 6 });
  });
});
