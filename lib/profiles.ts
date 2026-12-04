/**
 * People and their profiles: who appears in the timeline, and per-person stats
 * for all years or a single year. Pure functions; charts reuse the Exploration
 * query engine so the numbers match what Exploration would say.
 */
import { addDays, diffDays } from "./dates";
import { runQuery } from "./explore/query";
import type { ChartData } from "./explore/types";
import { splitPeople } from "./people";
import { fold } from "./search";
import { UNCATEGORIZED } from "./subcategories";
import type { Entry, ISODate, Term, TimelineData } from "./types";

/** Just enough of an Entry for a profile: listing, linking and counting. */
export type ProfileEntry = Pick<Entry, "id" | "title" | "tab" | "start" | "end" | "approximate" | "category" | "subcategories" | "people">;

export interface ProfileCourse {
  year: number;
  term: Term;
  name: string;
}

export interface PersonSummary {
  name: string;
  slug: string;
  events: number;
  courses: number;
  firstYear?: number;
  lastYear?: number;
  /** Events per tab, largest first. */
  tabs: { tab: string; count: number }[];
}

/** Everything a profile page needs, sent to the client once; stats are derived per year there. */
export interface ProfileData {
  name: string;
  slug: string;
  /** Every tab in doc order (for colours), not just this person's. */
  tabs: string[];
  /** Entries this person was at, oldest first. */
  entries: ProfileEntry[];
  courses: ProfileCourse[];
  /** Years with any entry or course, ascending. */
  years: number[];
  /** Everyone's slug, so companions can link to their profiles. */
  slugs: Record<string, string>;
}

export interface ProfileStats {
  events: number;
  /** Distinct days covered by their events (inside the year, when one is picked). */
  days: number;
  /** Events whose dates were coarser than a day; they make `days` approximate. */
  approximateEvents: number;
  first?: ProfileEntry;
  last?: ProfileEntry;
  /** Longest stretch with no event between two of their events. */
  longestGap?: { days: number; from: ISODate; to: ISODate };
  /** Per year (all years) or per month (one year), stacked by tab. */
  trend: ChartData;
  byTab: ChartData;
  byCategory: ChartData;
  /** Whether any event has a category (the category chart is pointless otherwise). */
  hasCategories: boolean;
  /** Who else was at their events, most shared first. */
  companions: { name: string; slug?: string; count: number }[];
  /** Newest first. */
  entries: ProfileEntry[];
  courses: ProfileCourse[];
}

/**
 * Names that aren't individual people (groups, relatives) and get no profile.
 * They still show on the timeline and in its people filter. Matched ignoring case and accents.
 */
export const HIDDEN_PROFILES = ["Family", "Mom"];
const HIDDEN = new Set(HIDDEN_PROFILES.map(fold));

/** URL-safe name: "Sarim K." → "sarim-k". */
export function personSlug(name: string): string {
  return fold(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** People named in a course's "with" text. */
const courseNames = (withWhom?: string) => (withWhom ? splitPeople(withWhom) : []);

/** Unique slug per person; names that slug the same (or to nothing) get a number. */
function slugMap(names: string[]): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  for (const name of [...names].sort((a, b) => a.localeCompare(b))) {
    const base = personSlug(name) || "person";
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    out.set(name, slug);
  }
  return out;
}

/** Every person from event People columns and course "with" lists, keyed by folded name. */
function collectPeople(data: TimelineData) {
  const people = new Map<string, { name: string; entries: Entry[]; courses: ProfileCourse[] }>();
  const get = (name: string) => {
    const key = fold(name);
    let p = people.get(key);
    // Event spellings win over course spellings: they've been unified across the doc.
    if (!p) people.set(key, (p = { name, entries: [], courses: [] }));
    return p;
  };
  for (const e of data.entries) for (const name of e.people ?? []) get(name).entries.push(e);
  for (const sem of data.semesters) {
    for (const c of sem.courses) {
      for (const name of courseNames(c.with)) get(name).courses.push({ year: sem.year, term: sem.term, name: c.name });
    }
  }
  for (const key of HIDDEN) people.delete(key);
  return people;
}

const yearsOf = (entries: Pick<Entry, "start" | "end">[], courses: ProfileCourse[]) => {
  const years = new Set<number>(courses.map((c) => c.year));
  for (const e of entries) for (let y = Number(e.start.slice(0, 4)); y <= Number(e.end.slice(0, 4)); y++) years.add(y);
  return [...years].sort((a, b) => a - b);
};

/** Everyone in the timeline, most events first (then most courses, then by name). */
export function listPeople(data: TimelineData): PersonSummary[] {
  const people = [...collectPeople(data).values()];
  const slugs = slugMap(people.map((p) => p.name));
  return people
    .map((p) => {
      const years = yearsOf(p.entries, p.courses);
      const tabCounts = new Map<string, number>();
      for (const e of p.entries) tabCounts.set(e.tab, (tabCounts.get(e.tab) ?? 0) + 1);
      return {
        name: p.name,
        slug: slugs.get(p.name)!,
        events: p.entries.length,
        courses: p.courses.length,
        firstYear: years[0],
        lastYear: years.at(-1),
        tabs: [...tabCounts].sort((a, b) => b[1] - a[1] || data.tabs.indexOf(a[0]) - data.tabs.indexOf(b[0])).map(([tab, count]) => ({ tab, count })),
      };
    })
    .sort((a, b) => b.events - a.events || b.courses - a.courses || a.name.localeCompare(b.name));
}

/** The profile for the person with this slug, or undefined if nobody has it. */
export function profileData(data: TimelineData, slug: string): ProfileData | undefined {
  const people = [...collectPeople(data).values()];
  const slugs = slugMap(people.map((p) => p.name));
  const person = people.find((p) => slugs.get(p.name) === slug);
  if (!person) return undefined;
  const entries = person.entries.map(({ id, title, tab, start, end, approximate, category, subcategories, people }) => ({
    id,
    title,
    tab,
    start,
    end,
    approximate,
    ...(category && { category }),
    ...(subcategories && { subcategories }),
    ...(people && { people }),
  }));
  return {
    name: person.name,
    slug,
    tabs: data.tabs,
    entries,
    courses: person.courses,
    years: yearsOf(entries, person.courses),
    slugs: Object.fromEntries(slugs),
  };
}

const maxDate = (a: ISODate, b: ISODate) => (a > b ? a : b);
const minDate = (a: ISODate, b: ISODate) => (a < b ? a : b);

/** Stats for one person, over every year (`year` null) or a single year. */
export function profileStats(p: ProfileData, year: number | null): ProfileStats {
  const from = year === null ? undefined : `${year}-01-01`;
  const to = year === null ? undefined : `${year}-12-31`;
  const inRange = p.entries.filter((e) => (!from || e.end >= from) && (!to || e.start <= to));
  const clip = (e: ProfileEntry) => ({ start: from ? maxDate(e.start, from) : e.start, end: to ? minDate(e.end, to) : e.end });

  // Distinct days, so overlapping events aren't counted twice.
  const days = new Set<ISODate>();
  for (const e of inRange) {
    const c = clip(e);
    for (let d = c.start; d <= c.end; d = addDays(d, 1)) days.add(d);
  }

  // Gaps between events, walking in start order and remembering how far events have reached.
  let longestGap: ProfileStats["longestGap"];
  const byStart = inRange.map(clip).sort((a, b) => a.start.localeCompare(b.start));
  let reach: ISODate | undefined;
  for (const c of byStart) {
    if (reach) {
      const gap = diffDays(reach, c.start) - 1;
      if (gap > 0 && (!longestGap || gap > longestGap.days)) longestGap = { days: gap, from: reach, to: c.start };
    }
    reach = reach ? maxDate(reach, c.end) : c.end;
  }

  const asEntries: Entry[] = inRange.map((e) => ({ ...e, rawDate: "", fields: [] }));
  const query = (groupBy: "year" | "month" | "tab" | "category", splitBy: "none" | "tab") => {
    const r = runQuery(asEntries, p.tabs, { groupBy, splitBy, from, to });
    const { groupBy: g, splitBy: s, metric, total, matched, groups, splitKeys } = r;
    return { groupBy: g, splitBy: s, metric, total, matched, groups, splitKeys };
  };

  const me = fold(p.name);
  const shared = new Map<string, number>();
  for (const e of inRange) for (const name of e.people ?? []) if (fold(name) !== me && !HIDDEN.has(fold(name))) shared.set(name, (shared.get(name) ?? 0) + 1);

  const newestFirst = [...inRange].sort((a, b) => b.start.localeCompare(a.start) || a.title.localeCompare(b.title));
  const TERM_ORDER: Term[] = ["Winter", "Spring/Summer", "Fall"];
  return {
    events: inRange.length,
    days: days.size,
    approximateEvents: inRange.filter((e) => e.approximate).length,
    first: newestFirst.at(-1),
    last: newestFirst[0],
    longestGap,
    trend: query(year === null ? "year" : "month", "tab"),
    byTab: query("tab", "none"),
    byCategory: query("category", "tab"),
    hasCategories: inRange.some((e) => e.subcategories?.some((c) => c !== UNCATEGORIZED) || (!e.subcategories && e.category?.trim())),
    companions: [...shared]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count, slug: p.slugs[name] })),
    entries: newestFirst,
    courses: p.courses
      .filter((c) => year === null || c.year === year)
      .sort((a, b) => b.year - a.year || TERM_ORDER.indexOf(b.term) - TERM_ORDER.indexOf(a.term) || a.name.localeCompare(b.name)),
  };
}
