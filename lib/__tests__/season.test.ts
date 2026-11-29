import { describe, expect, it } from "vitest";
import { pickSeason, seasonOf } from "../season";

describe("seasonOf", () => {
  it("maps months to meteorological seasons", () => {
    expect([12, 1, 2].map(seasonOf)).toEqual(["winter", "winter", "winter"]);
    expect([3, 4, 5].map(seasonOf)).toEqual(["spring", "spring", "spring"]);
    expect([6, 7, 8].map(seasonOf)).toEqual(["summer", "summer", "summer"]);
    expect([9, 10, 11].map(seasonOf)).toEqual(["autumn", "autumn", "autumn"]);
  });
});

describe("pickSeason", () => {
  it("returns null when nothing is visible", () => {
    expect(pickSeason([])).toBeNull();
  });
  it("picks the majority season", () => {
    // Centre-first order: Mar is nearest, but Jan + Feb outnumber it.
    expect(pickSeason([3, 2, 1])).toBe("winter");
  });
  it("breaks ties with the month nearest the centre", () => {
    expect(pickSeason([3, 2])).toBe("spring");
    expect(pickSeason([2, 3])).toBe("winter");
  });
});
