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
    const m: DayMarkers = {
      bike: f.bike,
      run: f.run,
      photo: entries.some((e) => e.media?.length),
      highSteps: f.steps > HIGH_STEPS,
    };
    if (m.bike || m.run || m.photo || m.highSteps) out.set(day, m);
  }
  return out;
}
