import { describe, expect, it } from "vitest";
import { layoutMonth } from "../calendarLayout";
import { dayIcons, dayMarkers } from "../dayMarkers";
import type { Entry } from "../types";

const entry = (id: string, start: string, end = start, extra: Partial<Entry> = {}): Entry => ({
  id,
  tab: "Hangouts",
  title: id,
  start,
  end,
  approximate: false,
  rawDate: start,
  fields: [],
  ...extra,
});

describe("dayMarkers people", () => {
  it("takes the single-day entry with the most people and ignores ranges", () => {
    const m = dayMarkers(
      layoutMonth(2026, 7, [
        entry("a", "2026-07-02", "2026-07-02", { people: ["Umesh"] }),
        entry("b", "2026-07-02", "2026-07-02", { people: ["Ali", "Saksham", "Asad"] }),
        entry("trip", "2026-07-05", "2026-07-09", { people: ["Sarim", "Hassan"] }),
      ]),
    );
    expect(m.get("2026-07-02")?.people).toEqual(["Ali", "Saksham", "Asad"]);
    expect(m.has("2026-07-06")).toBe(false);
  });
});

describe("dayIcons", () => {
  it("orders photo, people, then fitness", () => {
    expect(dayIcons({ bike: true, run: true, photo: true, highSteps: false, people: ["Umesh"] })).toEqual(["photo", "people", "bike", "run"]);
    expect(dayIcons({ bike: false, run: true, photo: false, highSteps: false, people: ["Umesh"] })).toEqual(["people", "run"]);
    expect(dayIcons({ bike: false, run: false, photo: false, highSteps: true })).toEqual([]);
    expect(dayIcons(undefined)).toEqual([]);
  });
});
