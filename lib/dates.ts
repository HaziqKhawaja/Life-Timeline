import type { ISODate } from "./types";

const pad = (n: number, w: number) => String(n).padStart(w, "0");

/** Build an ISO date string. `m` is 1-12. No validation is performed. */
export function toISO(y: number, m: number, d: number): ISODate {
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

/** Parse "YYYY-MM-DD" into numeric parts (m is 1-12). */
export function parseISO(iso: ISODate): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m, d };
}

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Number of days in month `m` (1-12) of year `y`. */
export function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

function toUTCms(iso: ISODate): number {
  const { y, m, d } = parseISO(iso);
  const dt = new Date(0);
  dt.setUTCFullYear(y, m - 1, d);
  return dt.getTime();
}

const DAY_MS = 86_400_000;

/** Add `n` (may be negative) days to an ISO date. */
export function addDays(iso: ISODate, n: number): ISODate {
  const dt = new Date(toUTCms(iso) + n * DAY_MS);
  return toISO(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Day of week, 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(iso: ISODate): number {
  return new Date(toUTCms(iso)).getUTCDay();
}

/** Whole days from `a` to `b` (b - a). Positive when b is later. */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTCms(b) - toUTCms(a)) / DAY_MS);
}
