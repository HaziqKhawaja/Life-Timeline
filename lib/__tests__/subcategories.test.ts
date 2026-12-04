import { describe, expect, it } from "vitest";
import { parseDocTabs } from "../parseDoc";
import { fitnessSubcategories, gameName, parseUniCategories, uniSubcategories } from "../subcategories";
import type { DocBlock } from "../types";

const para = (text: string): DocBlock => ({ type: "paragraph", text });

describe("fitnessSubcategories", () => {
  it("classifies activities", () => {
    expect(fitnessSubcategories("Stony Trail Left | Run")).toEqual(["Run"]);
    expect(fitnessSubcategories("Quick Kilometer - Home Loop | 5,364 steps (4.56 km) | Strava: Quick Kilometer — 1.12 km, 6:07 (5:27/km)")).toEqual(["Run"]);
    expect(fitnessSubcategories("Ride: Chill Bike Ride — 11.11 km")).toEqual(["Bike Ride"]);
    expect(fitnessSubcategories("1,273 steps (0.99 km) — Cycling (12.47 km, 62 min)")).toEqual(["Bike Ride"]);
    expect(fitnessSubcategories("Fitpark | Workout")).toEqual(["Workout"]);
  });

  it("puts hikes in their own subcategory even with steps", () => {
    expect(fitnessSubcategories("Wilcox Pass | 14,571 steps | Strava: Wilcox Pass Hike — 9.10 km")).toEqual(["Hike"]);
  });

  it("treats step counts and walks as Walk only when no activity is mentioned", () => {
    expect(fitnessSubcategories("11,186 steps (8.75 km)")).toEqual(["Walk"]);
    expect(fitnessSubcategories("Ted Harrison Loop | Night Walk")).toEqual(["Walk"]);
    expect(fitnessSubcategories("8,647 steps (8.07 km) — Run (5,391 steps)")).toEqual(["Run"]);
  });

  it("falls back to Other", () => {
    expect(fitnessSubcategories("Something else")).toEqual(["Other"]);
  });
});

describe("Uni categories", () => {
  const blocks = [para("Fall:"), para("MUSI 307"), para("EVENTS"), para("Category list:"), para("BK Hangout"), para("Food"), para("Career"), para("2022")];

  it("reads the category list", () => {
    expect(parseUniCategories(blocks)).toEqual(["BK Hangout", "Food", "Career"]);
  });

  it("matches categories before the slash, joined by & or +", () => {
    const cats = ["BK Hangout", "Food", "Career"];
    expect(uniSubcategories("Food & BK Hangout/, Great ramen", cats)).toEqual(["Food", "BK Hangout"]);
    expect(uniSubcategories("BK Hangout + Food/, combo", cats)).toEqual(["BK Hangout", "Food"]);
    expect(uniSubcategories("career", cats)).toEqual(["Career"]);
    expect(uniSubcategories("Won a Food voucher", cats)).toEqual(["Uncategorized"]);
    expect(uniSubcategories(undefined, cats)).toEqual(["Uncategorized"]);
  });
});

describe("gameName", () => {
  it("drops (?) markers", () => {
    expect(gameName("Broforce(?)")).toBe("Broforce");
  });
});

describe("parseDocTabs subcategories", () => {
  it("assigns subcategories and merges game spellings", () => {
    const table = (header: string[], rows: string[][]): DocBlock => ({ type: "table", rows: [header, ...rows] });
    const data = parseDocTabs([
      {
        title: "Gaming Timeline",
        blocks: [
          para("2020"),
          table(["Game", "People", "Date"], [
            ["CSGO", "", "Dec 1 2020"],
            ["Csgo", "", "Dec 2 2020"],
            ["CSGO", "", "Dec 3 2020"],
            ["Apex (?)", "", "Dec 4 2020"],
          ]),
        ],
      },
      {
        title: "Uni Timeline",
        blocks: [
          para("EVENTS"),
          para("Category list:"),
          para("Food"),
          para("Movie"),
          para("2026"),
          table(["Name", "Date", "Category/Notes"], [
            ["Jollibee", "Sept 6 2026", "Food"],
            ["Clubs Week", "Sept 7 2026", "Won voucher"],
          ]),
        ],
      },
    ]);
    expect(data.subcategories).toEqual({ Gaming: ["Apex", "CSGO"], Uni: ["Food", "Uncategorized"] });
    expect(data.entries.filter((e) => e.tab === "Gaming").map((e) => e.subcategories)).toEqual([["CSGO"], ["CSGO"], ["CSGO"], ["Apex"]]);
  });
});
