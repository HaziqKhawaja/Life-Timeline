import { fold } from "./search";

/** Header of the column that lists who was there, e.g. "People". */
export const PEOPLE_HEADER = /\b(people|persons?|with|who)\b/i;

/** Placeholders that don't name anyone. */
const NOT_A_PERSON = /^(others?|etc\.?|\.\.\.|…|n\/a|none|-+)$/i;

/**
 * Other spellings of the same person, mapped to the name to show everywhere
 * (timeline, people filter, Exploration, Profiles). Keys are matched ignoring
 * case and accents. Add a line whenever someone shows up twice, e.g.
 *   "sarim k": "Sarim",
 */
export const PERSON_ALIASES: Record<string, string> = {
  "hassan baig": "Hassan",
};

const ALIASES = new Map(Object.entries(PERSON_ALIASES).map(([k, v]) => [fold(k).trim(), v]));

/** The display name for `name`, after aliases. */
export function canonicalPerson(name: string): string {
  return ALIASES.get(fold(name)) ?? name;
}

/**
 * Splits a People cell into names: "Umesh, Sarim(?)" → ["Umesh", "Sarim"].
 * Separators are commas, semicolons, "&", "and", "+" and arrows ("=>", "->", "→");
 * "(?)" uncertainty marks are dropped; "Umar (feat. Omar)" counts both people;
 * placeholders like "others" are skipped;
 * aliases are resolved (see PERSON_ALIASES).
 */
export function splitPeople(cell: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  const expanded = cell.replace(/\s*\(\s*(?:feat\.?|ft\.?|featuring)\s+([^)]*)\)/gi, ", $1");
  for (const part of expanded.split(/\s*(?:,|;|&|\+|=>|->|→|\band\b)\s*/i)) {
    const cleaned = part
      .replace(/\(\s*\?\s*\)|\?+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned || NOT_A_PERSON.test(cleaned)) continue;
    const name = canonicalPerson(cleaned);
    const key = fold(name);
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

/**
 * Spellings that differ only in case or accents ("afnan" / "Afnan") become one:
 * every row gets the spelling used most often (ties: the first one seen).
 */
export function unifyPeopleSpelling<T extends { people?: string[] }>(rows: T[]): void {
  const counts = new Map<string, Map<string, number>>();
  for (const r of rows) {
    for (const p of r.people ?? []) {
      const key = fold(p);
      let m = counts.get(key);
      if (!m) counts.set(key, (m = new Map()));
      m.set(p, (m.get(p) ?? 0) + 1);
    }
  }
  const best = new Map<string, string>();
  for (const [key, m] of counts) {
    let top = "";
    let n = 0;
    for (const [spelling, c] of m) if (c > n) [top, n] = [spelling, c];
    best.set(key, top);
  }
  for (const r of rows) if (r.people) r.people = r.people.map((p) => best.get(fold(p)) ?? p);
}
