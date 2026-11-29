import { describe, expect, it } from "vitest";
import { dayFitness, parseSteps } from "../fitness";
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
