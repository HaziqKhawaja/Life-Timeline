import type { Entry, ISODate } from "./types";

/** Chip label of the fitness tab. */
export const FITNESS_TAB = "Fitness";

/** Days whose total step count is above this get highlighted. */
export const HIGH_STEPS = 20_000;

const BIKE = /\b(bik(e|es|ed|ing)|cycl(e|ed|ing)|bicycl\w*)\b/i;
const RUN = /\b(run|runs|running)\b/i;
const STEPS = /(\d[\d,.]*)\s*(k?)\s*steps?\b/i;

export const mentionsBike = (text: string) => BIKE.test(text);
export const mentionsRun = (text: string) => RUN.test(text);

/** The step count written in the text ("12,345 steps", "12k steps"), or null. */
export function parseSteps(text: string): { count: number; label: string } | null {
  const m = text.match(STEPS);
  if (!m) return null;
  const num = m[1].replace(/[,.]$/, "");
  if (m[2]) {
    const count = Math.round(Number(num.replace(/,/g, "")) * 1000);
    return Number.isFinite(count) ? { count, label: `${num}k` } : null;
  }
  if (!/^[\d,]+$/.test(num)) return null;
  const count = Number(num.replace(/,/g, ""));
  return { count, label: count.toLocaleString("en-US") };
}

/**
 * Title for a fitness row with a blank title, derived from its other cells:
 * "Bike Ride" if biking/cycling is mentioned, else "Run" if running is, else
 * "N Steps" from a step count. Returns "" when nothing matches.
 */
export function fitnessFallbackTitle(text: string): string {
  if (mentionsBike(text)) return "Bike Ride";
  if (mentionsRun(text)) return "Run";
  const steps = parseSteps(text);
  return steps ? `${steps.label} Steps` : "";
}

export interface DayFitness {
  bike: boolean;
  run: boolean;
  /** Total steps logged across the day's fitness entries. */
  steps: number;
}

/** Every cell of the entry except its date, joined for keyword matching. */
const entryText = (e: Entry) =>
  e.fields
    .filter((f) => f.value !== e.rawDate)
    .map((f) => f.value)
    .join(" | ");

/** What the day's fitness entries say: any bike ride, any run, and total steps. */
export function dayFitness(entries: Entry[] | undefined): DayFitness {
  const out: DayFitness = { bike: false, run: false, steps: 0 };
  for (const e of entries ?? []) {
    if (e.tab !== FITNESS_TAB) continue;
    const text = entryText(e);
    if (mentionsBike(text)) out.bike = true;
    if (mentionsRun(text)) out.run = true;
    out.steps += parseSteps(text)?.count ?? 0;
  }
  return out;
}

/** Per-day fitness summary for a set of single-day entries keyed by date. */
export function fitnessByDay(singles: Map<ISODate, Entry[]>): Map<ISODate, DayFitness> {
  const out = new Map<ISODate, DayFitness>();
  for (const [day, entries] of singles) {
    const f = dayFitness(entries);
    if (f.bike || f.run || f.steps) out.set(day, f);
  }
  return out;
}
