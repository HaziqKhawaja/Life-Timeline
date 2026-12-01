import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ExploreChart from "@/components/ExploreChart";
import { runQuery } from "../explore/query";
import { CHART_KINDS, type ChartSpec } from "../explore/types";
import type { Entry } from "../types";

const entries: Entry[] = Array.from({ length: 40 }, (_, i) => ({
  id: `e${i}`,
  tab: i % 3 ? "Gaming" : "Fitness",
  title: `Event ${i}`,
  start: `${2021 + (i % 4)}-${String((i % 12) + 1).padStart(2, "0")}-10`,
  end: `${2021 + (i % 4)}-${String((i % 12) + 1).padStart(2, "0")}-12`,
  approximate: false,
  rawDate: "",
  people: i % 2 ? ["Sarim K", "Ali"] : ["Sarim K"],
  category: i % 5 ? "LAN" : undefined,
  fields: [],
}));
const tabs = ["Gaming", "Fitness"];
const colorOf = (t: string) => (t === "Gaming" ? "#3b6fe0" : "#2f9e66");

const shapes = {
  byYear: runQuery(entries, tabs, { groupBy: "year" }),
  byMonthSplit: runQuery(entries, tabs, { groupBy: "month", splitBy: "tab" }),
  byPerson: runQuery(entries, tabs, { groupBy: "person", metric: "days" }),
  byCategory: runQuery(entries, tabs, { groupBy: "category", splitBy: "tab" }),
  single: runQuery(entries, tabs, {}),
  empty: runQuery(entries, tabs, { from: "1999", to: "1999", groupBy: "year" }),
};

describe("ExploreChart", () => {
  for (const [name, r] of Object.entries(shapes)) {
    for (const kind of CHART_KINDS) {
      it(`renders ${kind} for ${name} without NaN`, () => {
        const spec: ChartSpec = { kind, title: "T", data: r };
        const html = renderToStaticMarkup(<ExploreChart spec={spec} colorOf={colorOf} />);
        expect(html).not.toMatch(/NaN|Infinity|undefined/);
        if (name === "empty") expect(html).toContain("Nothing matched.");
      });
    }
  }
});
