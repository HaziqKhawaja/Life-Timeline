import type { ISODate } from "./types";

/** "Today" is computed in this timezone so the highlight and default year match your calendar, not the server's. */
const TIMEZONE = process.env.TIMEZONE ?? "America/Edmonton";

export function todayISO(): ISODate {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
