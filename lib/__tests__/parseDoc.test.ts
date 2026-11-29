import { describe, expect, it } from "vitest";
import { fitnessFallbackTitle } from "../fitness";
import { parseDocTabs, tabLabel } from "../parseDoc";
import type { DocTab } from "../types";

const p = (text: string) => ({ type: "paragraph" as const, text });
const t = (...rows: string[][]) => ({ type: "table" as const, rows });

const animes: DocTab = {
  title: "Animes Watched",
  blocks: [
    p("2021"),
    t(
      ["Name", "Date/Season"],
      ["Naruto", "April 2021 - June 2021 (Spring)"],
      ["Naruto Shippuden ", "June 2021 - Sept 2021 (Summer)"],
    ),
    p("2022"),
    t(
      ["Name", "Date/Season"],
      ["Hunter x Hunter", "April 2022 - May 2022"],
      ["One Piece Pre-timeskip", "May 2022 - Sept 2022"],
      ["One Piece", ""],
    ),
  ],
};

const uni: DocTab = {
  title: "Uni",
  blocks: [
    p("2026"),
    t(
      ["Name/Location(s)", "People", "Date", "Notes"],
      ["First Day Uni", "Sahib => Leah => Sarim, Hassan", "Sept 1 2026", "Won Mac Hall $10 voucher"],
      ["Devil Judge Episode", "Ali, Saksham", "Sept 4 2026", ""],
      ["D6 Tabletop Cafe", "Umesh, Sarim, Asad", "Sept 6 2026", "Started the Codenames Saga"],
    ),
  ],
};

const walking: DocTab = {
  title: "Walking Seasons",
  blocks: [
    p("2018"),
    t(
      ["Route", "People", "Category/Stats", "Media", "Date"],
      ["Fitpark", "", "Workout", "", "July 2 2018"],
      ["Stony Trail Left", "", "Run", "", "July 17, 2018"],
      ["Fitpark", "Ammar", "Workout", "", "July 19 2018"],
    ),
  ],
};

describe("parseDocTabs real examples", () => {
  const data = parseDocTabs([animes, uni, walking]);

  it("lists tabs in order", () => {
    expect(data.tabs).toEqual(["Animes Watched", "Uni", "Fitness"]);
  });

  it("parses animes incl. undated", () => {
    const a = data.entries.filter((e) => e.tab === "Animes Watched");
    expect(a.map((e) => [e.title, e.start, e.end, e.approximate])).toEqual([
      ["Naruto", "2021-04-01", "2021-06-30", true],
      ["Naruto Shippuden", "2021-06-01", "2021-09-30", true],
      ["Hunter x Hunter", "2022-04-01", "2022-05-31", true],
      ["One Piece Pre-timeskip", "2022-05-01", "2022-09-30", true],
    ]);
    expect(a[0].rawDate).toBe("April 2021 - June 2021 (Spring)");
    expect(data.undated).toEqual([
      {
        tab: "Animes Watched",
        title: "One Piece",
        rawDate: "",
        fields: [{ label: "Name", value: "One Piece" }],
      },
    ]);
  });

  it("parses uni with notes and fields", () => {
    const u = data.entries.filter((e) => e.tab === "Uni");
    expect(u.map((e) => e.start)).toEqual(["2026-09-01", "2026-09-04", "2026-09-06"]);
    expect(u[0].notes).toBe("Won Mac Hall $10 voucher");
    expect(u[1].notes).toBeUndefined();
    expect(u[0].approximate).toBe(false);
    expect(u[0].fields).toEqual([
      { label: "Name/Location(s)", value: "First Day Uni" },
      { label: "People", value: "Sahib => Leah => Sarim, Hassan" },
      { label: "Date", value: "Sept 1 2026" },
      { label: "Notes", value: "Won Mac Hall $10 voucher" },
    ]);
    expect(u[1].fields.map((f) => f.label)).toEqual(["Name/Location(s)", "People", "Date"]);
  });

  it("parses walking with whole-cell category", () => {
    const w = data.entries.filter((e) => e.tab === "Fitness");
    expect(w.map((e) => [e.title, e.category, e.start])).toEqual([
      ["Fitpark", "Workout", "2018-07-02"],
      ["Stony Trail Left", "Run", "2018-07-17"],
      ["Fitpark", "Workout", "2018-07-19"],
    ]);
    expect(w[2].fields.map((f) => f.label)).toEqual(["Route", "People", "Category/Stats", "Date"]);
  });

  it("sorts by start and produces unique ids", () => {
    const starts = data.entries.map((e) => e.start);
    expect(starts).toEqual([...starts].sort());
    const ids = data.entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(data.entries.find((e) => e.title === "Naruto")?.id).toBe("animes-watched-2021-0");
  });
});

describe("parseDocTabs edge cases", () => {
  it("accepts a leading year row in the table", () => {
    const d = parseDocTabs([
      {
        title: "Uni",
        blocks: [t(["2026", "", ""], ["Name", "Date"], ["Orientation", "Sept 1"])],
      },
    ]);
    expect(d.entries).toHaveLength(1);
    expect(d.entries[0].start).toBe("2026-09-01");
    expect(d.entries[0].id).toBe("uni-2026-0");
  });

  it("year row overrides a preceding paragraph; tab resets context", () => {
    const d = parseDocTabs([
      { title: "A", blocks: [p("2020"), t(["2021"], ["Name", "Date"], ["x", "Jan 5"])] },
      { title: "B", blocks: [t(["Name", "Date"], ["y", "Jan 5"])] },
    ]);
    expect(d.entries.map((e) => e.start)).toEqual(["2021-01-05"]);
    expect(d.undated.map((e) => e.title)).toEqual(["y"]);
  });

  it("uses the most recent year paragraph", () => {
    const d = parseDocTabs([
      {
        title: "A",
        blocks: [p("2019"), t(["Name", "Date"], ["a", "Jan 1"]), p(" 2020 "), t(["Name", "Date"], ["b", "Jan 1"])],
      },
    ]);
    expect(d.entries.map((e) => e.start)).toEqual(["2019-01-01", "2020-01-01"]);
  });

  it("joins separate start and end columns", () => {
    const d = parseDocTabs([
      {
        title: "Trips",
        blocks: [
          p("2024"),
          t(
            ["Event", "Start", "End"],
            ["Japan", "Mar 3", "Mar 20"],
            ["Day trip", "Apr 1", ""],
          ),
        ],
      },
    ]);
    expect(d.entries[0]).toMatchObject({
      title: "Japan",
      start: "2024-03-03",
      end: "2024-03-20",
      rawDate: "Mar 3 - Mar 20",
    });
    expect(d.entries[1]).toMatchObject({ start: "2024-04-01", end: "2024-04-01", rawDate: "Apr 1" });
  });

  it("skips blank rows, trims cells, collapses newlines", () => {
    const d = parseDocTabs([
      {
        title: "T",
        blocks: [
          p("2022"),
          t(
            ["Title", "Date", "Notes", "Type"],
            ["", "", " ", ""],
            ["  Movie\nnight ", " Jan 3 2022 ", "line1\nline2\r\nline3", " Social "],
          ),
        ],
      },
    ]);
    expect(d.entries).toHaveLength(1);
    expect(d.undated).toHaveLength(0);
    expect(d.entries[0].title).toBe("Movie, night");
    expect(d.entries[0].notes).toBe("line1, line2, line3");
    expect(d.entries[0].category).toBe("Social");
    expect(d.entries[0].rawDate).toBe("Jan 3 2022");
  });

  it("untitled rows with valid dates; empty-title bad-date rows dropped", () => {
    const d = parseDocTabs([
      {
        title: "T",
        blocks: [p("2022"), t(["Name", "Date"], ["", "Jan 3"], ["", "garbage"], ["Thing", "garbage"])],
      },
    ]);
    expect(d.entries.map((e) => e.title)).toEqual(["(untitled)"]);
    expect(d.undated.map((e) => [e.title, e.rawDate])).toEqual([["Thing", "garbage"]]);
  });

  it("falls back to column 0 for title and handles missing date column", () => {
    const d = parseDocTabs([
      { title: "T", blocks: [t(["Thing", "Other"], ["a", "b"])] },
    ]);
    expect(d.entries).toHaveLength(0);
    expect(d.undated).toEqual([
      {
        tab: "T",
        title: "a",
        rawDate: "",
        fields: [
          { label: "Thing", value: "a" },
          { label: "Other", value: "b" },
        ],
      },
    ]);
  });

  it("matches headers case-insensitively and finds date via When/Season", () => {
    const d = parseDocTabs([
      { title: "T", blocks: [p("2023"), t(["SHOW", "WHEN", "CATEGORY"], ["Dark", "Fall", "Drama"])] },
    ]);
    expect(d.entries[0]).toMatchObject({
      title: "Dark",
      start: "2023-09-01",
      end: "2023-12-31",
      approximate: true,
      category: "Drama",
    });
  });

  it("falls back to parenthetical season using the year context", () => {
    const d = parseDocTabs([
      { title: "T", blocks: [p("2021"), t(["Name", "Date/Season"], ["A", "(Spring)"])] },
    ]);
    expect(d.entries[0]).toMatchObject({ start: "2021-04-01", end: "2021-06-30" });
  });

  it("keeps empty tabs, tabs with only paragraphs, header-only tables", () => {
    const d = parseDocTabs([
      { title: "Empty", blocks: [] },
      { title: "Text", blocks: [p("hello")] },
      { title: "Header", blocks: [t(["Name", "Date"])] },
      { title: "Nothing", blocks: [t()] },
    ]);
    expect(d.tabs).toEqual(["Empty", "Text", "Header", "Nothing"]);
    expect(d.entries).toEqual([]);
    expect(d.undated).toEqual([]);
  });

  it("makes ids unique for repeated years and tab-name slug collisions", () => {
    const tbl = t(["Name", "Date"], ["a", "Jan 1"]);
    const d = parseDocTabs([
      { title: "My Tab!", blocks: [p("2020"), tbl, p("2020"), tbl] },
      { title: "my tab", blocks: [p("2020"), tbl] },
    ]);
    const ids = d.entries.map((e) => e.id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe("my-tab-2020-0");
  });

  it("uses 'x' when there is no year", () => {
    const d = parseDocTabs([{ title: "T", blocks: [t(["Name", "Date"], ["a", "Jan 1 2020"])] }]);
    expect(d.entries[0].id).toBe("t-x-0");
  });

  it("sorts ties by tab order", () => {
    const row = t(["Name", "Date"], ["x", "Jan 1 2020"]);
    const d = parseDocTabs([
      { title: "Zed", blocks: [row] },
      { title: "Alpha", blocks: [row] },
    ]);
    expect(d.entries.map((e) => e.tab)).toEqual(["Zed", "Alpha"]);
  });
});

describe("tabLabel", () => {
  it("drops journal tabs, strips 'timeline', renames walking seasons", () => {
    expect(tabLabel("Journal of Life")).toBeNull();
    expect(tabLabel("Diary")).toBeNull();
    expect(tabLabel("Dream Diary")).toBeNull();
    expect(tabLabel("Timeline")).toBeNull();
    expect(tabLabel("Uni Timeline")).toBe("Uni");
    expect(tabLabel("Timeline - Travel")).toBe("Travel");
    expect(tabLabel("Walking Seasons")).toBe("Fitness");
    expect(tabLabel("Animes Watched")).toBe("Animes Watched");
  });
});

describe("fitness title fallback", () => {
  it("derives a title from the row's other cells", () => {
    expect(fitnessFallbackTitle("Walk | 12345 steps")).toBe("12,345 Steps");
    expect(fitnessFallbackTitle("8,200 Steps")).toBe("8,200 Steps");
    expect(fitnessFallbackTitle("12k steps")).toBe("12k Steps");
    expect(fitnessFallbackTitle("Cycling along the river, 3000 steps")).toBe("Bike Ride");
    expect(fitnessFallbackTitle("biked to school")).toBe("Bike Ride");
    expect(fitnessFallbackTitle("Morning run")).toBe("Run");
    expect(fitnessFallbackTitle("brunch")).toBe("");
    expect(fitnessFallbackTitle("Workout")).toBe("");
  });

  it("applies only to blank titles in the Fitness tab", () => {
    const d = parseDocTabs([
      {
        title: "Walking Seasons",
        blocks: [
          t(
            ["Route", "Category/Stats", "Notes", "Date"],
            ["", "Walk", "10500 steps", "July 2 2018"],
            ["", "", "Went for a run", "July 3 2018"],
            ["", "", "Bike ride downtown", "July 4 2018"],
            ["Fitpark", "", "5000 steps", "July 5 2018"],
            ["", "Workout", "", "July 6 2018"],
          ),
        ],
      },
      { title: "Uni", blocks: [t(["Name", "Notes", "Date"], ["", "run", "Sept 1 2026"])] },
    ]);
    expect(d.entries.map((e) => e.title)).toEqual([
      "10,500 Steps",
      "Run",
      "Bike Ride",
      "Fitpark",
      "(untitled)",
      "(untitled)",
    ]);
  });
});
