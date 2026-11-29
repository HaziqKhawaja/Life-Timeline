import { describe, expect, it } from "vitest";
import { dayFitness, formatActivityText, parseSteps } from "../fitness";
import type { Entry } from "../types";

const entry = (tab: string, ...values: string[]): Entry => ({
  id: values.join("-"),
  tab,
  title: values[0],
  start: "2026-07-02",
  end: "2026-07-02",
  approximate: false,
  rawDate: "July 2 2026",
  fields: [...values.map((value, i) => ({ label: `C${i}`, value })), { label: "Date", value: "July 2 2026" }],
});

describe("parseSteps", () => {
  it("reads plain, comma and k counts", () => {
    expect(parseSteps("12345 steps")?.count).toBe(12345);
    expect(parseSteps("Walk · 21,400 steps")?.count).toBe(21400);
    expect(parseSteps("22.5k steps")?.count).toBe(22500);
    expect(parseSteps("Walk, 6.2 km")).toBeNull();
  });
});

describe("dayFitness", () => {
  it("flags bike and run from any non-date cell and sums steps", () => {
    const f = dayFitness([
      entry("Fitness", "Stony Trail", "Run"),
      entry("Fitness", "Bow River", "Cycling"),
      entry("Fitness", "", "12,000 steps"),
      entry("Fitness", "", "9000 steps"),
    ]);
    expect(f).toEqual({ bike: true, run: true, steps: 21000 });
  });

  it("ignores other tabs", () => {
    expect(dayFitness([entry("Uni", "Fun run", "30000 steps")])).toEqual({ bike: false, run: false, steps: 0 });
  });
});

describe("formatActivityText", () => {
  it("lays out a Strava segment after other stats", () => {
    expect(
      formatActivityText(
        '23,726 steps (18.69 km) — Walk (11,941 steps across 2 sessions) | Strava: First Run — 1.02 km, 6:45 (6:34/km) — "Horrible"',
      ),
    ).toBe("23,726 steps (18.69 km) — Walk (11,941 steps across 2 sessions)\nStrava:\n- First Run\n- 1.02 km, 6:45 (6:34/km)\n- Horrible");
  });

  it("handles Ride segments, trailing notes and missing descriptions", () => {
    expect(formatActivityText('Ride: Chill Bike Ride — 11.11 km, 56 min (12.0 km/h) — "Sike; it wasnt chill"')).toBe(
      "Ride:\n- Chill Bike Ride\n- 11.11 km, 56 min (12.0 km/h)\n- Sike; it wasnt chill",
    );
    expect(formatActivityText('Strava: Interval Run — 4.05 km, 36:02 (8:53/km) — "3 min walk 3 min run x6" (Rainy szn)')).toBe(
      "Strava:\n- Interval Run\n- 4.05 km, 36:02 (8:53/km)\n- 3 min walk 3 min run x6 (Rainy szn)",
    );
    expect(formatActivityText('Strava: Second Run — 2.01 km, 15:22 (7:37/km) — "Not as horrible"; ')).toBe(
      "Strava:\n- Second Run\n- 2.01 km, 15:22 (7:37/km)\n- Not as horrible",
    );
    expect(formatActivityText("12,798 steps | Strava: Fifth Run — 3.00 km, 22:03 (7:21/km)")).toBe(
      "12,798 steps\nStrava:\n- Fifth Run\n- 3.00 km, 22:03 (7:21/km)",
    );
  });

  it("leaves other text alone", () => {
    expect(formatActivityText("1,273 steps (0.99 km) — Cycling (12.47 km, 62 min)")).toBe("1,273 steps (0.99 km) — Cycling (12.47 km, 62 min)");
  });

  it("counts a Ride segment as a bike ride", () => {
    expect(dayFitness([entry("Fitness", "Monterey Park", "Ride: Chill — 11 km, 56 min")]).bike).toBe(true);
    expect(dayFitness([entry("Fitness", "Pride parade", "Walk")]).bike).toBe(false);
  });
});
