import type { Entry, UndatedEntry } from "./types";

export type SearchHit =
  | { kind: "entry"; entry: Entry; match?: FieldMatch }
  | { kind: "undated"; entry: UndatedEntry; match?: FieldMatch };

/** The first non-title field that matched, shown under the result so it's clear why it's there. */
export interface FieldMatch {
  label: string;
  value: string;
}

/** Lowercase and strip accents, so "cafe" finds "Café". */
export const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whitespace-separated words; every one must match somewhere in the row. */
export const queryTerms = (q: string) => fold(q).split(/\s+/).filter(Boolean);

type Searchable = Pick<Entry, "tab" | "title" | "people" | "fields">;

function matchRow(row: Searchable, terms: string[]): { ok: boolean; match?: FieldMatch } {
  const title = fold(row.title);
  // Title first, then the doc tab (acts as a category), people, then every column as written.
  const others: FieldMatch[] = [
    { label: "Tab", value: row.tab },
    ...(row.people?.length ? [{ label: "People", value: row.people.join(", ") }] : []),
    ...row.fields.filter((f) => f.value !== row.title),
  ];
  const folded = others.map((f) => fold(f.value));
  let match: FieldMatch | undefined;
  for (const t of terms) {
    if (title.includes(t)) continue;
    const i = folded.findIndex((v) => v.includes(t));
    if (i < 0) return { ok: false };
    match ??= others[i];
  }
  return { ok: true, match };
}

/**
 * Every entry and undated row matching all words of `query`, across all years.
 * Dated hits come newest first; undated rows follow in document order.
 */
export function search(entries: Entry[], undated: UndatedEntry[], query: string): SearchHit[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  const hits: SearchHit[] = [];
  for (const entry of entries) {
    const r = matchRow(entry, terms);
    if (r.ok) hits.push({ kind: "entry", entry, match: r.match });
  }
  hits.sort((a, b) => (b.entry as Entry).start.localeCompare((a.entry as Entry).start) || a.entry.title.localeCompare(b.entry.title));
  for (const entry of undated) {
    const r = matchRow(entry, terms);
    if (r.ok) hits.push({ kind: "undated", entry, match: r.match });
  }
  return hits;
}

/** Splits `text` into plain and highlighted parts for the given terms (case-insensitive). */
export function highlight(text: string, terms: string[]): { text: string; hit: boolean }[] {
  const escaped = terms.filter(Boolean).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return [{ text, hit: false }];
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  return text
    .split(re)
    .filter(Boolean)
    .map((part) => ({ text: part, hit: escaped.some((t) => new RegExp(`^${t}$`, "i").test(part)) }));
}

/** A window of `value` around the first matched term, so long notes stay readable in a result row. */
export function excerpt(value: string, terms: string[], radius = 50): string {
  const lower = value.toLowerCase();
  const at = Math.min(...terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0), Infinity);
  if (!Number.isFinite(at) || value.length <= radius * 2) return value;
  const start = Math.max(0, at - radius);
  const end = Math.min(value.length, at + radius);
  return `${start > 0 ? "…" : ""}${value.slice(start, end).trim()}${end < value.length ? "…" : ""}`;
}
