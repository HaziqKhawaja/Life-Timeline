import { daysInMonth, dayOfWeek, toISO } from "./dates";
import type { Entry, ISODate } from "./types";

export interface RangeSegment {
  entry: Entry;
  /** 0-based column (0 = Sunday). */
  colStart: number;
  /** Inclusive. */
  colEnd: number;
  lane: number;
  /** The entry started before this week/month segment. */
  continuesLeft: boolean;
  /** The entry continues after this week/month segment. */
  continuesRight: boolean;
}

export interface WeekLayout {
  /** 7 cells, null for days outside the month. */
  days: (ISODate | null)[];
  segments: RangeSegment[];
  /** Number of lanes used by bars in this week. */
  laneCount: number;
}

export interface MonthLayout {
  year: number;
  month: number; // 1-12
  weeks: WeekLayout[];
  /** Single-day entries keyed by date. */
  singles: Map<ISODate, Entry[]>;
  /** Total lanes used anywhere in the month (lanes are stable across the month's weeks). */
  laneCount: number;
  entryCount: number;
}

export const isRange = (e: Entry) => e.start !== e.end;

/** Multi-day anime entries use a softer, lower-contrast bar so long watch spans don't overpower the calendar. */
export const isSubtleBar = (e: Entry) => isRange(e) && /\banimes?\b/i.test(e.tab);

/**
 * Lay out a month: Sunday-first week grid, multi-day entries as bars with
 * lanes that stay consistent across weeks, single-day entries bucketed by date.
 */
export function layoutMonth(year: number, month: number, entries: Entry[]): MonthLayout {
  const first = toISO(year, month, 1);
  const last = toISO(year, month, daysInMonth(year, month));

  const inMonth = entries.filter((e) => e.start <= last && e.end >= first);
  const singles = new Map<ISODate, Entry[]>();
  const ranges: Entry[] = [];
  for (const e of inMonth) {
    if (isRange(e)) ranges.push(e);
    else singles.set(e.start, [...(singles.get(e.start) ?? []), e]);
  }

  // Greedy lane assignment on the month-clipped intervals: earliest start first, longest first.
  ranges.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? 1 : a.end > b.end ? -1 : 0));
  const laneEnds: ISODate[] = [];
  const laneOf = new Map<string, number>();
  for (const e of ranges) {
    const s = e.start < first ? first : e.start;
    const end = e.end > last ? last : e.end;
    let lane = laneEnds.findIndex((le) => le < s);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = end;
    laneOf.set(e.id, lane);
  }

  const weeks: WeekLayout[] = [];
  const lead = dayOfWeek(first);
  const total = daysInMonth(year, month);
  for (let cell = 0; cell < lead + total; cell += 7) {
    const days: (ISODate | null)[] = [];
    for (let c = 0; c < 7; c++) {
      const d = cell + c - lead + 1;
      days.push(d >= 1 && d <= total ? toISO(year, month, d) : null);
    }
    const present = days.filter((d): d is ISODate => d !== null);
    const ws = present[0];
    const we = present[present.length - 1];
    const segments: RangeSegment[] = [];
    for (const e of ranges) {
      if (e.start > we || e.end < ws) continue;
      const s = e.start < ws ? ws : e.start;
      const en = e.end > we ? we : e.end;
      segments.push({
        entry: e,
        colStart: days.indexOf(s),
        colEnd: days.indexOf(en),
        lane: laneOf.get(e.id)!,
        continuesLeft: e.start < s,
        continuesRight: e.end > en,
      });
    }
    const laneCount = segments.reduce((m, sg) => Math.max(m, sg.lane + 1), 0);
    weeks.push({ days, segments, laneCount });
  }

  return { year, month, weeks, singles, laneCount: laneEnds.length, entryCount: inMonth.length };
}

export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

export function formatDate(iso: ISODate): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTH_NAMES[m - 1].slice(0, 3)} ${d}, ${y}`;
}

export function formatRange(e: Entry): string {
  const prefix = e.approximate ? "≈ " : "";
  return e.start === e.end ? prefix + formatDate(e.start) : `${prefix}${formatDate(e.start)} – ${formatDate(e.end)}`;
}

/** Colors per tab, in tab order. Tuned to read on both light and dark backgrounds. */
export const PALETTE = ["#2f9e66", "#3b6fe0", "#d9480f", "#ae3ec9", "#e8a800", "#0c9fb5", "#e0457b", "#7a8a00"];
export const tabColor = (tabs: string[], tab: string) => PALETTE[Math.max(0, tabs.indexOf(tab)) % PALETTE.length];
