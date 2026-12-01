import { MONTH_NAMES } from "./calendarLayout";
import type { ISODate } from "./types";

/** "Mar 5, 2022", or "Mar 5" without the year. */
export function formatDay(iso: ISODate, withYear = true): string {
  return `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${Number(iso.slice(8, 10))}${withYear ? `, ${iso.slice(0, 4)}` : ""}`;
}

/** "Mar 5, 2022", "Apr 28 – May 3, 2023", with "~" for approximate dates. */
export function formatRange(e: { start: ISODate; end: ISODate; approximate: boolean }): string {
  const sameYear = e.start.slice(0, 4) === e.end.slice(0, 4);
  const text = e.start === e.end ? formatDay(e.start) : `${formatDay(e.start, !sameYear)} – ${formatDay(e.end)}`;
  return e.approximate ? `~${text}` : text;
}
