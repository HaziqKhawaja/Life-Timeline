import { describe, expect, it } from "vitest";
import { addDays, dayOfWeek, daysInMonth, diffDays, parseISO, toISO } from "../dates";
import { parseDateCell, SEASONS } from "../parseDate";

const r = (raw: string, ctx?: number) => {
  const x = parseDateCell(raw, ctx);
  return x && [x.start, x.end, x.approximate];
};

describe("dates helpers", () => {
  it("toISO / parseISO round trip", () => {
    expect(toISO(2018, 7, 2)).toBe("2018-07-02");
    expect(parseISO("2018-07-02")).toEqual({ y: 2018, m: 7, d: 2 });
  });
  it("daysInMonth handles leap years", () => {
    expect(daysInMonth(2024, 2)).toBe(29);
    expect(daysInMonth(2023, 2)).toBe(28);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(2021, 4)).toBe(30);
    expect(daysInMonth(2021, 12)).toBe(31);
  });
  it("addDays crosses month/year/leap boundaries", () => {
    expect(addDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addDays("2023-02-28", 1)).toBe("2023-03-01");
    expect(addDays("2024-12-31", 1)).toBe("2025-01-01");
    expect(addDays("2025-01-01", -1)).toBe("2024-12-31");
    expect(addDays("2024-03-10", 0)).toBe("2024-03-10");
  });
  it("dayOfWeek is 0=Sunday", () => {
    expect(dayOfWeek("2026-09-06")).toBe(0);
    expect(dayOfWeek("2018-07-02")).toBe(1);
    expect(dayOfWeek("2000-01-01")).toBe(6);
  });
  it("diffDays is b - a", () => {
    expect(diffDays("2018-07-02", "2018-07-19")).toBe(17);
    expect(diffDays("2018-07-19", "2018-07-02")).toBe(-17);
    expect(diffDays("2024-02-28", "2024-03-01")).toBe(2);
    expect(diffDays("2020-01-01", "2021-01-01")).toBe(366);
  });
});

describe("parseDateCell single dates", () => {
  it("parses documented examples", () => {
    expect(r("Sept 1 2026")).toEqual(["2026-09-01", "2026-09-01", false]);
    expect(r("July 17, 2018")).toEqual(["2018-07-17", "2018-07-17", false]);
    expect(r("Jul 2 2018")).toEqual(["2018-07-02", "2018-07-02", false]);
    expect(r("2 July 2018")).toEqual(["2018-07-02", "2018-07-02", false]);
    expect(r("7/2/2018")).toEqual(["2018-07-02", "2018-07-02", false]);
    expect(r("7/2/18")).toEqual(["2018-07-02", "2018-07-02", false]);
    expect(r("2018-07-02")).toEqual(["2018-07-02", "2018-07-02", false]);
  });
  it("uses contextYear for yearless dates", () => {
    expect(r("July 2", 2019)).toEqual(["2019-07-02", "2019-07-02", false]);
    expect(r("July 2")).toBeNull();
  });
  it("handles month abbreviations, case, trailing dots", () => {
    expect(r("SEPT. 4 2026")?.[0]).toBe("2026-09-04");
    expect(r("sep 4 2026")?.[0]).toBe("2026-09-04");
    expect(r("Dec. 25, 2020")?.[0]).toBe("2020-12-25");
    expect(r("sEpTeMbEr 4 2026")?.[0]).toBe("2026-09-04");
    expect(r("1st March 2020")?.[0]).toBe("2020-03-01");
  });
  it("validates days (leap years)", () => {
    expect(r("Feb 29 2024")).toEqual(["2024-02-29", "2024-02-29", false]);
    expect(r("Feb 29 2023")).toBeNull();
    expect(r("Feb 29", 2024)?.[0]).toBe("2024-02-29");
    expect(r("Feb 29", 2023)).toBeNull();
    expect(r("Apr 31 2021")).toBeNull();
    expect(r("13/1/2020")?.[0]).toBe("2020-01-13");
  });
});

describe("parseDateCell coarse dates", () => {
  it("month", () => {
    expect(r("April 2021")).toEqual(["2021-04-01", "2021-04-30", true]);
    expect(r("Feb 2024")).toEqual(["2024-02-01", "2024-02-29", true]);
    expect(r("Feb 2023")).toEqual(["2023-02-01", "2023-02-28", true]);
  });
  it("year", () => {
    expect(r("2021")).toEqual(["2021-01-01", "2021-12-31", true]);
  });
  it("seasons", () => {
    expect(r("Winter 2021")).toEqual(["2021-01-01", "2021-03-31", true]);
    expect(r("Spring 2021")).toEqual(["2021-04-01", "2021-06-30", true]);
    expect(r("Summer 2021")).toEqual(["2021-07-01", "2021-08-31", true]);
    expect(r("Fall 2021")).toEqual(["2021-09-01", "2021-12-31", true]);
    expect(r("Autumn 2023")).toEqual(["2023-09-01", "2023-12-31", true]);
    expect(r("Fall", 2020)).toEqual(["2020-09-01", "2020-12-31", true]);
    expect(r("Fall")).toBeNull();
    expect(SEASONS.autumn).toEqual(SEASONS.fall);
  });
});

describe("parseDateCell ranges", () => {
  it("coarse start and end", () => {
    expect(r("April 2021 - June 2021 (Spring)")).toEqual(["2021-04-01", "2021-06-30", true]);
    expect(r("June 2021 - Sept 2021 (Summer)")).toEqual(["2021-06-01", "2021-09-30", true]);
    expect(r("April 2022 - May 2022")).toEqual(["2022-04-01", "2022-05-31", true]);
    expect(r("May 2022 - Sept 2022")).toEqual(["2022-05-01", "2022-09-30", true]);
  });
  it("separators", () => {
    const want = ["2024-03-03", "2024-04-10", false];
    expect(r("Mar 3 2024 - Apr 10 2024")).toEqual(want);
    expect(r("Mar 3 2024 – Apr 10 2024")).toEqual(want);
    expect(r("Mar 3 2024—Apr 10 2024")).toEqual(want);
    expect(r("Mar 3 2024 to Apr 10 2024")).toEqual(want);
    expect(r("Mar 3 2024 TO Apr 10 2024")).toEqual(want);
    expect(r("3/3/2024-4/10/2024")).toEqual(want);
  });
  it("tight hyphen between words", () => {
    expect(r("April-June 2021")).toEqual(["2021-04-01", "2021-06-30", true]);
    expect(r("Mar 3-10, 2024")).toEqual(["2024-03-03", "2024-03-10", false]);
  });
  it("does not split ISO dates", () => {
    expect(r("2018-07-02")).toEqual(["2018-07-02", "2018-07-02", false]);
    expect(r("2018-07-02 - 2018-07-10")).toEqual(["2018-07-02", "2018-07-10", false]);
    expect(r("2018-07-02 to 2018-08-01")).toEqual(["2018-07-02", "2018-08-01", false]);
  });
  it("borrows the end year for the start", () => {
    expect(r("Mar 3 - Apr 10 2024")).toEqual(["2024-03-03", "2024-04-10", false]);
  });
  it("rolls start back a year if it would be after end", () => {
    expect(r("Dec 20 - Jan 5 2025")).toEqual(["2024-12-20", "2025-01-05", false]);
    expect(r("Dec 20 - Jan 5", 2025)).toEqual(["2024-12-20", "2025-01-05", false]);
    expect(r("Fall - Winter 2021")).toEqual(["2020-09-01", "2021-03-31", true]);
  });
  it("bumps end year when only the start has a year", () => {
    expect(r("Dec 20 2024 - Jan 5")).toEqual(["2024-12-20", "2025-01-05", false]);
  });
  it("bare end day takes the start month", () => {
    expect(r("Mar 3 - 10, 2024")).toEqual(["2024-03-03", "2024-03-10", false]);
    expect(r("Mar 3 2024 - 10")).toEqual(["2024-03-03", "2024-03-10", false]);
    expect(r("Mar 3 - 10", 2024)).toEqual(["2024-03-03", "2024-03-10", false]);
    expect(r("Mar 3 - 10")).toBeNull();
    expect(r("Feb 20 - 30 2023")).toBeNull();
  });
  it("uses contextYear when neither side has a year", () => {
    expect(r("April - June", 2021)).toEqual(["2021-04-01", "2021-06-30", true]);
    expect(r("Mar 3 - Apr 10", 2024)).toEqual(["2024-03-03", "2024-04-10", false]);
    expect(r("Mar 3 - Apr 10")).toBeNull();
  });
  it("swaps reversed ranges", () => {
    expect(r("Apr 10 2024 - Mar 3 2024")).toEqual(["2024-03-03", "2024-04-10", false]);
  });
  it("approximate if either side is coarse", () => {
    expect(r("Mar 3 2024 - June 2024")).toEqual(["2024-03-03", "2024-06-30", true]);
    expect(r("Spring 2021 - Fall 2021")).toEqual(["2021-04-01", "2021-12-31", true]);
    expect(r("2020 - 2022")).toEqual(["2020-01-01", "2022-12-31", true]);
  });
  it("rejects 3+ parts", () => {
    expect(r("Mar 3 2024 - Apr 4 2024 - May 5 2024")).toBeNull();
  });
});

describe("parseDateCell parentheticals", () => {
  it("strips parenthetical notes", () => {
    expect(r("Mar 3 2024 (Sunday)")).toEqual(["2024-03-03", "2024-03-03", false]);
  });
  it("falls back to a parenthetical season", () => {
    expect(r("(Spring)", 2021)).toEqual(["2021-04-01", "2021-06-30", true]);
    expect(r("TBD (Summer)", 2021)).toEqual(["2021-07-01", "2021-08-31", true]);
    expect(r("(Fall 2019)")).toEqual(["2019-09-01", "2019-12-31", true]);
    expect(r("(Spring)")).toBeNull();
    expect(r("(some note)", 2021)).toBeNull();
  });
});

describe("parseDateCell invalid input", () => {
  it("returns null and never throws", () => {
    for (const s of ["", "   ", "abc", "-", " - ", "Smarch 4 2020", "13/45/2020", "0 Jan 2020", "99999", "Mar 3 - ", "(", "))((", "2020-13-01"]) {
      expect(() => parseDateCell(s, 2020)).not.toThrow();
      expect(parseDateCell(s)).toBeNull();
    }
    expect(parseDateCell(undefined as unknown as string)).toBeNull();
  });
  it("handles non-breaking spaces and extra whitespace", () => {
    expect(r("Sept 1  2026")?.[0]).toBe("2026-09-01");
  });
});
