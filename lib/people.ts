/** Header of the column that lists who was there, e.g. "People". */
export const PEOPLE_HEADER = /\b(people|persons?|with|who)\b/i;

/** Placeholders that don't name anyone. */
const NOT_A_PERSON = /^(others?|etc\.?|\.\.\.|…|n\/a|none|-+)$/i;

/**
 * Splits a People cell into names: "Umesh, Sarim(?)" → ["Umesh", "Sarim"].
 * Separators are commas, semicolons, "&", "and", "+" and arrows ("=>", "->", "→");
 * "(?)" uncertainty marks are dropped; placeholders like "others" are skipped.
 */
export function splitPeople(cell: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const part of cell.split(/\s*(?:,|;|&|\+|=>|->|→|\band\b)\s*/i)) {
    const name = part
      .replace(/\(\s*\?\s*\)|\?+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!name || NOT_A_PERSON.test(name)) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}
