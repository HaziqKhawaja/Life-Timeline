/**
 * Deterministic queries over the timeline for the Exploration agent.
 *
 * The agent never counts anything itself: it describes what it wants (filters,
 * grouping, metric) and this module produces the numbers the charts show.
 */
import { daysInMonth, diffDays } from "../dates";
import { fold, queryTerms } from "../search";
import type { Entry, ISODate, TimelineData } from "../types";

export const GROUP_BYS = ["none", "year", "month", "tab", "person", "category"] as const;
export const SPLIT_BYS = ["none", "tab", "person", "category"] as const;
export const METRICS = ["count", "days"] as const;

export type GroupBy = (typeof GROUP_BYS)[number];
export type SplitBy = (typeof SPLIT_BYS)[number];
export type Metric = (typeof METRICS)[number];

export interface QueryInput {
  /** Doc tab names; matched loosely ("gaming" finds "Gaming"). Empty means every tab. */
  tabs?: string[];
  /** People; matched loosely ("sarim" finds "Sarim K"). */
  people?: string[];
  /** "any": at least one of the people was there; "all": every one of them was. */
  peopleMatch?: "any" | "all";
  /** Words that must all appear somewhere in the row (title, notes, category, any column). */
  text?: string;
  /** Inclusive range; entries overlapping it count. Accepts YYYY, YYYY-MM or YYYY-MM-DD. */
  from?: string;
  to?: string;
  groupBy?: GroupBy;
  /** Second dimension, for stacked bars or one line per series. */
  splitBy?: SplitBy;
  /** "count": number of entries; "days": days covered, clipped to the range. */
  metric?: Metric;
}

export interface QueryGroup {
  key: string;
  label: string;
  value: number;
  /** Value per split key, when `splitBy` is set. */
  split?: Record<string, number>;
}

export interface QueryResult {
  /** The filters after name resolution, as actually applied. */
  applied: { tabs: string[]; people: string[]; peopleMatch: "any" | "all"; text?: string; from?: ISODate; to?: ISODate };
  groupBy: GroupBy;
  splitBy: SplitBy;
  metric: Metric;
  /** Matched entries (count) or total days covered (days). */
  total: number;
  /** Number of matched entries, whatever the metric. */
  matched: number;
  groups: QueryGroup[];
  /** Split keys in display order (largest first). */
  splitKeys: string[];
  /** Matched entry ids, newest first. */
  entryIds: string[];
  /** Things worth telling the user: loose name matches, merged groups, etc. */
  notes: string[];
}

/** A problem with the query itself; the message is written for the agent so it can retry. */
export class QueryError extends Error {}

const TIME_GROUPS = new Set<GroupBy>(["year", "month"]);
const MAX_GROUPS = 20;
const MAX_SPLITS = 8;
const MAX_MONTHS = 240;
const OTHER = "Other";
const UNCATEGORIZED = "Uncategorized";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------- Input validation ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function stringList(v: unknown, field: string): string[] | undefined {
  if (v === undefined || v === null) return undefined;
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) throw new QueryError(`"${field}" must be a list of strings.`);
  const list = v.map((x) => x.trim()).filter(Boolean);
  return list.length ? list : undefined;
}

function oneOf<T extends string>(v: unknown, options: readonly T[], field: string): T | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || !options.includes(v as T)) throw new QueryError(`"${field}" must be one of: ${options.join(", ")}.`);
  return v as T;
}

function optionalString(v: unknown, field: string): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new QueryError(`"${field}" must be a string.`);
  return v.trim() || undefined;
}

/** Validates untrusted tool input into a QueryInput. */
export function parseQueryInput(raw: unknown): QueryInput {
  if (!isObject(raw)) throw new QueryError("Query input must be an object.");
  return {
    tabs: stringList(raw.tabs, "tabs"),
    people: stringList(raw.people, "people"),
    peopleMatch: oneOf(raw.peopleMatch, ["any", "all"] as const, "peopleMatch"),
    text: optionalString(raw.text, "text"),
    from: optionalString(raw.from, "from"),
    to: optionalString(raw.to, "to"),
    groupBy: oneOf(raw.groupBy, GROUP_BYS, "groupBy"),
    splitBy: oneOf(raw.splitBy, SPLIT_BYS, "splitBy"),
    metric: oneOf(raw.metric, METRICS, "metric"),
  };
}

/** "2022" → 2022-01-01 (start) / 2022-12-31 (end); "2024-02" → 2024-02-01 / 2024-02-29. */
export function normalizeDate(value: string, edge: "start" | "end"): ISODate {
  const m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(value.trim());
  if (!m) throw new QueryError(`Dates must look like YYYY, YYYY-MM or YYYY-MM-DD (got "${value}").`);
  const y = Number(m[1]);
  const month = m[2] ? Number(m[2]) : edge === "start" ? 1 : 12;
  if (month < 1 || month > 12) throw new QueryError(`"${value}" has an invalid month.`);
  const maxDay = daysInMonth(y, month);
  const day = m[3] ? Number(m[3]) : edge === "start" ? 1 : maxDay;
  if (day < 1 || day > maxDay) throw new QueryError(`"${value}" has an invalid day.`);
  return `${m[1]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// ---------- Name resolution ----------

/**
 * Matches each wanted name against the known ones: exact (ignoring case and accents) first,
 * then any known name with a word starting with it ("sarim" → "Sarim K"), then substring.
 * Returns one set of matches per wanted name.
 */
export function resolveNames(wanted: string[], known: string[], kind: string, notes: string[]): string[][] {
  const folded = known.map((k) => ({ name: k, f: fold(k) }));
  return wanted.map((w) => {
    const fw = fold(w).trim();
    const exact = folded.filter((k) => k.f === fw);
    if (exact.length) return exact.map((k) => k.name);
    const byWord = folded.filter((k) => k.f.split(/[\s\-_/().]+/).some((part) => part.startsWith(fw)));
    const loose = byWord.length ? byWord : fw.length >= 3 ? folded.filter((k) => k.f.includes(fw)) : [];
    if (!loose.length) {
      const sample = known.slice(0, 30).join(", ");
      throw new QueryError(`No ${kind} matches "${w}". Known ${kind}s include: ${sample}${known.length > 30 ? ", …" : ""}.`);
    }
    const names = loose.map((k) => k.name);
    notes.push(`"${w}" matched ${kind}${names.length > 1 ? "s" : ""}: ${names.join(", ")}.`);
    return names;
  });
}

// ---------- Helpers ----------

const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);
const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);

/** Inclusive day count. */
const spanDays = (a: ISODate, b: ISODate) => diffDays(a, b) + 1;

export function periodLabel(groupBy: GroupBy, key: string): string {
  if (groupBy === "month") return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
  return key;
}

/** Every year or month key from `start` to `end`, inclusive. */
function periodKeys(groupBy: "year" | "month", start: ISODate, end: ISODate): string[] {
  const keys: string[] = [];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  const endY = Number(end.slice(0, 4));
  const endM = Number(end.slice(5, 7));
  if (groupBy === "year") {
    for (; y <= endY; y++) keys.push(String(y));
    return keys;
  }
  while (y < endY || (y === endY && m <= endM)) {
    keys.push(`${y}-${String(m).padStart(2, "0")}`);
    if (keys.length > MAX_MONTHS) {
      throw new QueryError(`That spans more than ${MAX_MONTHS} months; group by "year" or narrow the date range.`);
    }
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return keys;
}

const periodStart = (groupBy: "year" | "month", key: string): ISODate => (groupBy === "year" ? `${key}-01-01` : `${key}-01`);
const periodEnd = (groupBy: "year" | "month", key: string): ISODate =>
  groupBy === "year" ? `${key}-12-31` : `${key}-${String(daysInMonth(Number(key.slice(0, 4)), Number(key.slice(5, 7)))).padStart(2, "0")}`;

// ---------- Query ----------

export function runQuery(entries: Entry[], tabs: string[], input: QueryInput): QueryResult {
  const notes: string[] = [];
  const groupBy = input.groupBy ?? "none";
  const splitBy = input.splitBy ?? "none";
  const metric = input.metric ?? "count";
  const peopleMatch = input.peopleMatch ?? "any";
  if (splitBy !== "none" && splitBy === groupBy) throw new QueryError(`"splitBy" can't be the same as "groupBy".`);

  const from = input.from ? normalizeDate(input.from, "start") : undefined;
  const to = input.to ? normalizeDate(input.to, "end") : undefined;
  if (from && to && from > to) throw new QueryError(`"from" (${from}) is after "to" (${to}).`);

  const tabSet = input.tabs ? new Set(resolveNames(input.tabs, tabs, "tab", notes).flat()) : undefined;

  const allPeople = [...new Set(entries.flatMap((e) => e.people ?? []))].sort((a, b) => a.localeCompare(b));
  const personGroups = input.people ? resolveNames(input.people, allPeople, "person", notes) : undefined;
  const wantedPeople = personGroups ? new Set(personGroups.flat()) : undefined;

  const terms = input.text ? queryTerms(input.text) : [];

  const matched = entries.filter((e) => {
    if (tabSet && !tabSet.has(e.tab)) return false;
    if (from && e.end < from) return false;
    if (to && e.start > to) return false;
    if (personGroups) {
      const here = new Set(e.people ?? []);
      const hit = (group: string[]) => group.some((p) => here.has(p));
      if (peopleMatch === "all" ? !personGroups.every(hit) : !personGroups.some(hit)) return false;
    }
    if (terms.length) {
      const hay = fold([e.title, e.tab, ...(e.people ?? []), ...e.fields.map((f) => f.value)].join(" \n "));
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
  matched.sort((a, b) => b.start.localeCompare(a.start) || a.title.localeCompare(b.title));

  // The part of each entry inside the requested range.
  const clip = (e: Entry) => ({ start: from ? maxDate(e.start, from) : e.start, end: to ? minDate(e.end, to) : e.end });

  // Keys an entry contributes to for a categorical dimension.
  let missingPeople = 0;
  const keysFor = (dim: "tab" | "person" | "category" | "none", e: Entry): string[] => {
    if (dim === "tab") return [e.tab];
    if (dim === "category") return e.subcategories?.length ? e.subcategories : [e.category?.trim() || UNCATEGORIZED];
    if (dim === "person") {
      const people = (e.people ?? []).filter((p) => !wantedPeople || wantedPeople.has(p));
      if (!people.length) missingPeople++;
      return people;
    }
    return ["all"];
  };

  const totals = new Map<string, number>();
  const splits = new Map<string, Map<string, number>>();
  const add = (key: string, splitKeys: string[], amount: number) => {
    totals.set(key, (totals.get(key) ?? 0) + amount);
    if (splitBy === "none") return;
    let m = splits.get(key);
    if (!m) splits.set(key, (m = new Map()));
    for (const s of splitKeys) m.set(s, (m.get(s) ?? 0) + amount);
  };

  let total = 0;
  for (const e of matched) {
    const c = clip(e);
    const days = spanDays(c.start, c.end);
    total += metric === "days" ? days : 1;
    const splitKeys = splitBy === "none" ? [] : keysFor(splitBy, e);

    if (groupBy === "year" || groupBy === "month") {
      if (metric === "count") {
        // An entry counts once, in the period where it starts (within the range).
        add(groupBy === "year" ? c.start.slice(0, 4) : c.start.slice(0, 7), splitKeys, 1);
      } else {
        // Days are spread over every period the entry covers.
        for (const key of periodKeys(groupBy, c.start, c.end)) {
          const overlap = spanDays(maxDate(c.start, periodStart(groupBy, key)), minDate(c.end, periodEnd(groupBy, key)));
          if (overlap > 0) add(key, splitKeys, overlap);
        }
      }
    } else {
      const amount = metric === "days" ? days : 1;
      for (const key of keysFor(groupBy, e)) add(key, splitKeys, amount);
    }
  }
  if (missingPeople && (groupBy === "person" || splitBy === "person")) {
    notes.push(`${missingPeople} matching entr${missingPeople === 1 ? "y has" : "ies have"} no people listed and ${missingPeople === 1 ? "isn't" : "aren't"} in the per-person numbers.`);
  }
  if ((groupBy === "person" || splitBy === "person") && metric === "count") {
    notes.push("Per-person numbers count an entry once for each person at it, so they can add up to more than the total.");
  }

  // Order split keys by size and fold the tail into "Other".
  let splitKeys: string[] = [];
  if (splitBy !== "none") {
    const splitTotals = new Map<string, number>();
    for (const m of splits.values()) for (const [k, v] of m) splitTotals.set(k, (splitTotals.get(k) ?? 0) + v);
    const ordered = [...splitTotals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
    splitKeys = ordered.length > MAX_SPLITS ? [...ordered.slice(0, MAX_SPLITS - 1), OTHER] : ordered;
    if (ordered.length > MAX_SPLITS) notes.push(`Only the top ${MAX_SPLITS - 1} ${splitBy} values are shown separately; the rest are in "${OTHER}".`);
  }
  const splitFor = (key: string): Record<string, number> | undefined => {
    if (splitBy === "none") return undefined;
    const out: Record<string, number> = Object.fromEntries(splitKeys.map((k) => [k, 0]));
    for (const [k, v] of splits.get(key) ?? []) {
      const slot = k in out ? k : OTHER;
      out[slot] = (out[slot] ?? 0) + v;
    }
    return out;
  };

  let groups: QueryGroup[];
  if (TIME_GROUPS.has(groupBy)) {
    // Fill empty periods so a chart shows the gaps. Use the asked-for range, else the data's extent.
    const g = groupBy as "year" | "month";
    const starts = matched.map((e) => clip(e).start);
    const ends = matched.map((e) => clip(e).end);
    const lo = from ?? (starts.length ? starts.reduce(minDate) : undefined);
    const hi = to ?? (ends.length ? ends.reduce(maxDate) : undefined);
    const keys = lo && hi ? periodKeys(g, lo, metric === "count" && !to ? starts.reduce(maxDate) : hi) : [];
    groups = keys.map((key) => ({ key, label: periodLabel(g, key), value: totals.get(key) ?? 0, split: splitFor(key) }));
  } else {
    const ordered = [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    groups = ordered.slice(0, MAX_GROUPS).map(([key, value]) => ({ key, label: groupBy === "none" ? "Total" : key, value, split: splitFor(key) }));
    if (ordered.length > MAX_GROUPS) {
      const rest = ordered.slice(MAX_GROUPS);
      notes.push(`Showing the top ${MAX_GROUPS} of ${ordered.length} ${groupBy} values; ${rest.length} smaller ones are merged into "${OTHER}".`);
      const restSplit = splitBy === "none" ? undefined : Object.fromEntries(splitKeys.map((k) => [k, 0]));
      if (restSplit) for (const [key] of rest) for (const [k, v] of Object.entries(splitFor(key) ?? {})) restSplit[k] += v;
      groups.push({ key: OTHER, label: OTHER, value: rest.reduce((n, [, v]) => n + v, 0), split: restSplit });
    }
  }

  return {
    applied: { tabs: tabSet ? [...tabSet] : [], people: wantedPeople ? [...wantedPeople] : [], peopleMatch, text: input.text, from, to },
    groupBy,
    splitBy,
    metric,
    total,
    matched: matched.length,
    groups,
    splitKeys,
    entryIds: matched.map((e) => e.id),
    notes,
  };
}

// ---------- Overview for the agent ----------

export interface TimelineOverview {
  tabs: { name: string; entries: number; firstYear?: number; lastYear?: number; columns: string[]; categories: { name: string; entries: number }[] }[];
  people: { name: string; entries: number }[];
  undatedRows: number;
}

/** What's in the timeline: tab names, their columns and categories, and who appears. */
export function describeTimeline(data: TimelineData): TimelineOverview {
  const count = <T,>(items: T[]) => {
    const m = new Map<T, number>();
    for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const tabs = data.tabs.map((name) => {
    const rows = data.entries.filter((e) => e.tab === name);
    const years = rows.flatMap((e) => [Number(e.start.slice(0, 4)), Number(e.end.slice(0, 4))]);
    return {
      name,
      entries: rows.length,
      firstYear: years.length ? Math.min(...years) : undefined,
      lastYear: years.length ? Math.max(...years) : undefined,
      columns: count(rows.flatMap((e) => e.fields.map((f) => f.label))).map(([label]) => label),
      categories: count(rows.flatMap((e) => (e.subcategories?.length ? e.subcategories : e.category ? [e.category.trim()] : [])))
        .slice(0, 20)
        .map(([c, entries]) => ({ name: c, entries })),
    };
  });
  const people = count(data.entries.flatMap((e) => e.people ?? []))
    .slice(0, 200)
    .map(([name, entries]) => ({ name, entries }));
  return { tabs, people, undatedRows: data.undated.length };
}
