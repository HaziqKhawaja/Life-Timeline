import type { TimelineData } from "../types";

/** Starter questions built from what's actually in the timeline. */
export function buildSuggestions(data: TimelineData, thisYear: number): string[] {
  const out: string[] = [];
  const countBy = (keys: string[]) => {
    const m = new Map<string, number>();
    for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  };
  const tabsBySize = countBy(data.entries.map((e) => e.tab));
  const years = data.entries.map((e) => Number(e.start.slice(0, 4)));
  if (!tabsBySize.length) return out;
  const lastYear = Math.min(thisYear, Math.max(...years));
  const topPerson = countBy(data.entries.flatMap((e) => e.people ?? []))[0];

  out.push(`How many ${tabsBySize[0]} entries did I have each year?`);
  if (topPerson) {
    const tab = countBy(data.entries.filter((e) => e.people?.includes(topPerson)).map((e) => e.tab))[0];
    const first = topPerson.split(/\s+/)[0];
    out.push(`How many ${tab} events was ${first} involved in from ${lastYear - 2} to ${lastYear}?`);
    out.push(`Who did I do the most with in ${lastYear}?`);
  }
  out.push(`Which months of ${lastYear} were the busiest, by tab?`);
  return out;
}
