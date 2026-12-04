import { describe, expect, it } from "vitest";
import { unifyPeopleSpelling } from "../people";
import { listPeople, personSlug, profileData, profileStats } from "../profiles";
import type { Entry, TimelineData } from "../types";

let n = 0;
const entry = (tab: string, start: string, end: string, people: string[], extra: Partial<Entry> = {}): Entry => ({
  id: `e${++n}`,
  tab,
  title: `${tab} ${start}`,
  start,
  end,
  approximate: false,
  rawDate: start,
  fields: [],
  people,
  ...extra,
});

const data: TimelineData = {
  tabs: ["Fitness", "Gaming", "Uni"],
  entries: [
    entry("Fitness", "2022-03-01", "2022-03-01", ["Sarim", "Umesh"], { category: "Hike" }),
    entry("Gaming", "2022-03-01", "2022-03-03", ["Sarim"]),
    entry("Gaming", "2022-12-30", "2023-01-02", ["Sarim", "Leah"]),
    entry("Fitness", "2023-06-10", "2023-06-10", ["Sarim", "Umesh"], { category: "Walk" }),
    entry("Fitness", "2023-07-01", "2023-07-01", ["Umesh", "Family", "Mom"]),
  ],
  undated: [],
  semesters: [{ year: 2021, term: "Fall", courses: [{ name: "CPSC 231", with: "Sarim, Henry" }] }],
  subcategories: {},
};

describe("personSlug", () => {
  it("makes URL-safe slugs", () => {
    expect(personSlug("Sarim K.")).toBe("sarim-k");
    expect(personSlug("Zoë")).toBe("zoe");
  });
});

describe("listPeople", () => {
  it("lists everyone from events and courses, most events first", () => {
    const people = listPeople(data);
    expect(people.map((p) => [p.name, p.events, p.courses])).toEqual([
      ["Sarim", 4, 1],
      ["Umesh", 3, 0],
      ["Leah", 1, 0],
      ["Henry", 0, 1],
    ]);
    expect(people[0]).toMatchObject({ firstYear: 2021, lastYear: 2023, tabs: [{ tab: "Fitness", count: 2 }, { tab: "Gaming", count: 2 }] });
  });
});

describe("hidden profiles", () => {
  it("leaves Family and Mom out of the grid, profiles and companions", () => {
    expect(listPeople(data).map((p) => p.name)).not.toContain("Family");
    expect(profileData(data, "mom")).toBeUndefined();
    expect(profileStats(profileData(data, "umesh")!, null).companions.map((c) => c.name)).toEqual(["Sarim"]);
  });
});

describe("profileStats", () => {
  const sarim = profileData(data, "sarim")!;

  it("finds the profile by slug and lists their years", () => {
    expect(sarim.name).toBe("Sarim");
    expect(sarim.years).toEqual([2021, 2022, 2023]);
    expect(profileData(data, "nobody")).toBeUndefined();
  });

  it("totals every year", () => {
    const st = profileStats(sarim, null);
    expect(st.events).toBe(4);
    // Mar 1–3 (overlap counted once) + Dec 30–Jan 2 + Jun 10.
    expect(st.days).toBe(3 + 4 + 1);
    expect(st.first?.start).toBe("2022-03-01");
    expect(st.last?.start).toBe("2023-06-10");
    expect(st.longestGap).toEqual({ days: 301, from: "2022-03-03", to: "2022-12-30" });
    expect(st.trend.groups.map((g) => [g.key, g.value])).toEqual([["2022", 3], ["2023", 1]]);
    expect(st.byTab.groups.map((g) => [g.key, g.value])).toEqual([["Fitness", 2], ["Gaming", 2]]);
    expect(st.companions).toEqual([
      { name: "Umesh", count: 2, slug: "umesh" },
      { name: "Leah", count: 1, slug: "leah" },
    ]);
    expect(st.courses).toEqual([{ year: 2021, term: "Fall", name: "CPSC 231" }]);
  });

  it("narrows to one year, clipping events that cross it", () => {
    const st = profileStats(sarim, 2023);
    expect(st.events).toBe(2);
    expect(st.days).toBe(2 + 1); // Jan 1–2 + Jun 10
    expect(st.trend.groupBy).toBe("month");
    expect(st.trend.groups).toHaveLength(12);
    // The New Year's event counts in January, so the bars add up to the event total.
    expect(st.trend.groups[0].value).toBe(1);
    expect(st.trend.groups[5].value).toBe(1);
    expect(st.courses).toEqual([]);
    expect(st.hasCategories).toBe(true);
  });

  it("handles a year with only courses", () => {
    const st = profileStats(sarim, 2021);
    expect(st.events).toBe(0);
    expect(st.longestGap).toBeUndefined();
    expect(st.courses).toHaveLength(1);
  });

  it("groups byCategory using subcategories instead of raw category notes", () => {
    const d: TimelineData = {
      tabs: ["Uni", "Fitness"],
      entries: [
        entry("Uni", "2026-09-06", "2026-09-06", ["Umesh"], { category: "Food & BK Hangout/, Great ramen", subcategories: ["Food", "BK Hangout"] }),
        entry("Uni", "2026-09-07", "2026-09-07", ["Umesh"], { category: "BK Hangout/, Codenames", subcategories: ["BK Hangout"] }),
        entry("Fitness", "2026-09-08", "2026-09-08", ["Umesh"], { category: "Run/, 2k in 6:06 min/km", subcategories: ["Run"] }),
      ],
      undated: [],
      semesters: [],
      subcategories: { Uni: ["BK Hangout", "Food"], Fitness: ["Run"] },
    };
    const st = profileStats(profileData(d, "umesh")!, null);
    expect(st.hasCategories).toBe(true);
    expect(st.byCategory.groups.map((g) => [g.key, g.value])).toEqual([
      ["BK Hangout", 2],
      ["Food", 1],
      ["Run", 1],
    ]);
  });
});

describe("unifyPeopleSpelling", () => {
  it("uses the most common spelling for case variants", () => {
    const rows = [{ people: ["Afnan"] }, { people: ["afnan", "Leah"] }, { people: ["Afnan"] }, {}];
    unifyPeopleSpelling(rows);
    expect(rows.map((r) => r.people)).toEqual([["Afnan"], ["Afnan", "Leah"], ["Afnan"], undefined]);
  });
});
