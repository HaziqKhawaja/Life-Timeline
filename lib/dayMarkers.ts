import type { MonthLayout } from "./calendarLayout";
import { dayFitness, HIGH_STEPS } from "./fitness";
import type { Entry, ISODate } from "./types";

export interface DayMarkers {
  bike: boolean;
  run: boolean;
  /** Some entry on (or starting on) this day has an image. */
  photo: boolean;
  /** The day's Fitness entries total more than HIGH_STEPS steps. */
  highSteps: boolean;
  /** People from the day's single-day entry with the most people; omitted when nobody else was there. */
  people?: string[];
}

/** More than this many people makes an event a crowd, which gets a golden glow. */
export const CROWD_SIZE = 4;

export function isCrowd(people: string[] | undefined): boolean {
  return (people?.length ?? 0) > CROWD_SIZE;
}

export type DayIcon = "photo" | "people" | "bike" | "run";

/** The day's icons, most important first: photo, then people, then fitness. */
export function dayIcons(m: DayMarkers | undefined): DayIcon[] {
  if (!m) return [];
  return (["photo", "people", "bike", "run"] as const).filter((k) => (k === "people" ? !!m.people : m[k]));
}

/** Corner icons and highlights for each day of the month that has any. */
export function dayMarkers(layout: MonthLayout): Map<ISODate, DayMarkers> {
  const byDay = new Map<ISODate, Entry[]>(layout.singles);
  // Ranges with photos mark their first day in this month.
  for (const w of layout.weeks) {
    for (const sg of w.segments) {
      if (!sg.continuesLeft && sg.entry.media?.length) {
        const day = w.days[sg.colStart]!;
        byDay.set(day, [...(byDay.get(day) ?? []), sg.entry]);
      }
    }
  }

  const out = new Map<ISODate, DayMarkers>();
  for (const [day, entries] of byDay) {
    const f = dayFitness(entries);
    // Only single-day entries count for people, so a trip doesn't mark every day it spans.
    const people = (layout.singles.get(day) ?? []).reduce<string[] | undefined>(
      (most, e) => ((e.people?.length ?? 0) > (most?.length ?? 0) ? e.people : most),
      undefined,
    );
    const m: DayMarkers = {
      bike: f.bike,
      run: f.run,
      photo: entries.some((e) => e.media?.length),
      highSteps: f.steps > HIGH_STEPS,
      ...(people && { people }),
    };
    if (m.bike || m.run || m.photo || m.highSteps || m.people) out.set(day, m);
  }
  return out;
}
