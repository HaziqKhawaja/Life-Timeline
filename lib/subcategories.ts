import { FITNESS_TAB, mentionsBike, mentionsRun, parseSteps } from "./fitness";
import type { DocBlock, Entry } from "./types";

export const GAMING_TAB = "Gaming";
export const UNI_TAB = "Uni";

/** Fitness subcategories, in display order. */
export const FITNESS_SUBS = ["Walk", "Run", "Bike Ride", "Hike", "Workout", "Other"] as const;
export const UNCATEGORIZED = "Uncategorized";

const HIKE = /\bhik(e|es|ed|ing)\b/i;
const WORKOUT = /\b(work\s?outs?|gym|fitpark)\b/i;
const WALK = /\bwalk(s|ed|ing)?\b/i;

/**
 * Fitness subcategories of a row's text. Activities (hike, ride, run, workout)
 * win; a row is a Walk only when it mentions none of them but has a step count
 * or says "walk". Rows matching nothing are "Other".
 */
export function fitnessSubcategories(text: string): string[] {
  if (HIKE.test(text)) return ["Hike"];
  const subs: string[] = [];
  if (mentionsRun(text)) subs.push("Run");
  if (mentionsBike(text)) subs.push("Bike Ride");
  if (WORKOUT.test(text)) subs.push("Workout");
  if (subs.length) return subs;
  if (parseSteps(text) || WALK.test(text)) return ["Walk"];
  return ["Other"];
}

/**
 * The Uni tab's "Category list:" paragraphs: one category per line, ending at
 * the next year heading or table.
 */
export function parseUniCategories(blocks: DocBlock[]): string[] {
  const out: string[] = [];
  let inList = false;
  for (const block of blocks) {
    if (block.type !== "paragraph") {
      if (inList) break;
      continue;
    }
    const text = block.text.trim();
    if (/^categor(y|ies)( list)?:?$/i.test(text)) {
      inList = true;
      continue;
    }
    if (!inList || !text) continue;
    if (/^\d{4}$/.test(text)) break;
    out.push(text);
  }
  return out;
}

/**
 * Categories written at the start of a Uni "Category/Notes" cell, before the
 * first "/" ("Food & BK Hangout/Great ramen", "BK Hangout + Food"). Only names
 * from the category list count, spelled as in the list. None → Uncategorized.
 */
export function uniSubcategories(cell: string | undefined, categories: string[]): string[] {
  const lookup = new Map(categories.map((c) => [c.toLowerCase(), c]));
  const head = (cell ?? "").split("/")[0];
  const found = head
    .split(/\s*[&+]\s*|\s*,\s*/)
    .map((p) => lookup.get(p.trim().toLowerCase()))
    .filter((c): c is string => !!c);
  return found.length ? [...new Set(found)] : [UNCATEGORIZED];
}

/** Game name from a Gaming row's title, without "(?)" markers. */
export const gameName = (title: string) => title.replace(/\s*\(\?\)\s*/g, " ").trim();

/** Every cell of the entry except its date, joined for keyword matching. */
const entryText = (e: Entry) =>
  e.fields
    .filter((f) => f.value !== e.rawDate)
    .map((f) => f.value)
    .join(" | ");

/**
 * Sets `subcategories` on Fitness, Uni and Gaming entries, and returns each such
 * tab's subcategories in display order. Game names are merged ignoring case,
 * using the most common spelling.
 */
export function assignSubcategories(entries: Entry[], uniCategories: string[]): Record<string, string[]> {
  const games = new Map<string, Map<string, number>>();
  for (const e of entries) {
    if (e.tab === FITNESS_TAB) e.subcategories = fitnessSubcategories(entryText(e));
    else if (e.tab === UNI_TAB) e.subcategories = uniSubcategories(e.category, uniCategories);
    else if (e.tab === GAMING_TAB) {
      const name = gameName(e.title);
      const spellings = games.get(name.toLowerCase()) ?? new Map<string, number>();
      spellings.set(name, (spellings.get(name) ?? 0) + 1);
      games.set(name.toLowerCase(), spellings);
    }
  }

  const gameLabel = new Map(
    [...games].map(([key, spellings]) => [key, [...spellings].sort((a, b) => b[1] - a[1])[0][0]]),
  );
  for (const e of entries) {
    if (e.tab === GAMING_TAB) e.subcategories = [gameLabel.get(gameName(e.title).toLowerCase())!];
  }

  const present = (tab: string) => new Set(entries.filter((e) => e.tab === tab).flatMap((e) => e.subcategories ?? []));
  const out: Record<string, string[]> = {};
  const fit = present(FITNESS_TAB);
  if (fit.size) out[FITNESS_TAB] = FITNESS_SUBS.filter((s) => fit.has(s));
  const uni = present(UNI_TAB);
  if (uni.size) out[UNI_TAB] = [...uniCategories.filter((c) => uni.has(c)), ...(uni.has(UNCATEGORIZED) ? [UNCATEGORIZED] : [])];
  if (gameLabel.size) out[GAMING_TAB] = [...gameLabel.values()].sort((a, b) => a.localeCompare(b));
  return out;
}
