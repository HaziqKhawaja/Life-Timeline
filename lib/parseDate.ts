import { daysInMonth, toISO } from "./dates";
import type { ISODate } from "./types";

/** Season ranges as [month, day] (month 1-12), inclusive. */
export const SEASONS: Record<
  string,
  { start: [number, number]; end: [number, number] }
> = {
  winter: { start: [1, 1], end: [3, 31] },
  spring: { start: [4, 1], end: [6, 30] },
  summer: { start: [7, 1], end: [8, 31] },
  fall: { start: [9, 1], end: [12, 31] },
  autumn: { start: [9, 1], end: [12, 31] },
};

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};

type Partial =
  | { k: "day"; y?: number; m: number; d: number }
  | { k: "month"; y?: number; m: number }
  | { k: "year"; y: number }
  | { k: "season"; y?: number; s: string }
  | { k: "dayonly"; d: number; y?: number };

interface Resolved {
  start: ISODate;
  end: ISODate;
  coarse: boolean;
}

type Tok =
  | { t: "m"; v: number }
  | { t: "s"; v: string }
  | { t: "y"; v: number }
  | { t: "n"; v: number };

function classify(raw: string): Tok | null {
  const w = raw.replace(/\.+$/, "").toLowerCase();
  if (!w) return null;
  if (/^\d{4}$/.test(w)) return { t: "y", v: Number(w) };
  const ord = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(w);
  if (ord) return { t: "n", v: Number(ord[1]) };
  if (w in MONTHS) return { t: "m", v: MONTHS[w] };
  if (w in SEASONS) return { t: "s", v: w };
  return null;
}

function parseSide(text: string): Partial | null {
  const t = text.trim().replace(/[.,;]+$/, "").trim().toLowerCase();
  if (!t) return null;

  let mm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (mm) return { k: "day", y: +mm[1], m: +mm[2], d: +mm[3] };

  mm = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/.exec(t);
  if (mm) {
    let m = +mm[1];
    let d = +mm[2];
    if (m > 12 && d <= 12) [m, d] = [d, m];
    let y: number | undefined;
    if (mm[3]) y = mm[3].length === 2 ? 2000 + +mm[3] : +mm[3];
    return { k: "day", y, m, d };
  }

  const toks: Tok[] = [];
  for (const w of t.replace(/,/g, " ").split(/\s+/)) {
    const c = classify(w);
    if (!c) return null;
    toks.push(c);
  }
  const sig = toks.map((x) => x.t).join("");
  const v = toks.map((x) => x.v);
  switch (sig) {
    case "y": return { k: "year", y: v[0] as number };
    case "m": return { k: "month", m: v[0] as number };
    case "my": return { k: "month", m: v[0] as number, y: v[1] as number };
    case "mn": return { k: "day", m: v[0] as number, d: v[1] as number };
    case "mny": return { k: "day", m: v[0] as number, d: v[1] as number, y: v[2] as number };
    case "nm": return { k: "day", m: v[1] as number, d: v[0] as number };
    case "nmy": return { k: "day", m: v[1] as number, d: v[0] as number, y: v[2] as number };
    case "s": return { k: "season", s: v[0] as string };
    case "sy": return { k: "season", s: v[0] as string, y: v[1] as number };
    case "n": return { k: "dayonly", d: v[0] as number };
    case "ny": return { k: "dayonly", d: v[0] as number, y: v[1] as number };
    default: return null;
  }
}

function validYear(y: number) {
  return y >= 1000 && y <= 9999;
}

function resolve(p: Partial, y: number): Resolved | null {
  if (!validYear(y)) return null;
  switch (p.k) {
    case "day": {
      if (p.m < 1 || p.m > 12 || p.d < 1 || p.d > daysInMonth(y, p.m)) return null;
      const iso = toISO(y, p.m, p.d);
      return { start: iso, end: iso, coarse: false };
    }
    case "month": {
      if (p.m < 1 || p.m > 12) return null;
      return { start: toISO(y, p.m, 1), end: toISO(y, p.m, daysInMonth(y, p.m)), coarse: true };
    }
    case "year":
      return { start: toISO(y, 1, 1), end: toISO(y, 12, 31), coarse: true };
    case "season": {
      const s = SEASONS[p.s];
      if (!s) return null;
      return {
        start: toISO(y, s.start[0], s.start[1]),
        end: toISO(y, s.end[0], s.end[1]),
        coarse: true,
      };
    }
    default:
      return null;
  }
}

/** Split into 1 or 2 range parts; ISO dates are protected from hyphen splitting. */
function splitRange(text: string): string[] {
  const isos: string[] = [];
  const masked = text.replace(/\d{4}-\d{1,2}-\d{1,2}/g, (m) => {
    isos.push(m);
    return `\u0001${isos.length - 1}\u0001`;
  });
  return masked
    .split(/\s+-\s+|\s*[–—]\s*|\s+to\s+|(?<=[A-Za-z0-9\u0001])-(?=[A-Za-z0-9\u0001])/i)
    .map((p) => p.replace(/\u0001(\d+)\u0001/g, (_, i) => isos[+i]).trim());
}

function parseCore(
  text: string,
  contextYear?: number,
): { start: ISODate; end: ISODate; approximate: boolean } | null {
  const parts = splitRange(text);
  if (parts.length === 1) {
    const p = parseSide(parts[0]);
    if (!p || p.k === "dayonly") return null;
    const y = p.y ?? contextYear;
    if (y === undefined) return null;
    const r = resolve(p, y);
    return r && { start: r.start, end: r.end, approximate: r.coarse };
  }
  if (parts.length !== 2) return null;

  const L = parseSide(parts[0]);
  let R = parseSide(parts[1]);
  if (!L || !R || L.k === "dayonly") return null;
  let derived = false;
  if (R.k === "dayonly") {
    if (L.k !== "day") return null;
    R = { k: "day", y: R.y, m: L.m, d: R.d };
    derived = true;
  }

  let yR = R.y ?? L.y ?? contextYear;
  if (yR === undefined) return null;
  let yL = L.y ?? yR;
  let rl = resolve(L, yL);
  let rr = resolve(R, yR);
  if (!rl || !rr) return null;

  if (rl.start > rr.end) {
    if (L.y === undefined) {
      yL -= 1;
      rl = resolve(L, yL);
    } else if (R.y === undefined && !derived) {
      yR += 1;
      rr = resolve(R, yR);
    }
    if (!rl || !rr) return null;
  }

  let start = rl.start;
  let end = rr.end;
  if (end < start) [start, end] = [end, start];
  return { start, end, approximate: rl.coarse || rr.coarse };
}

export function parseDateCell(
  raw: string,
  contextYear?: number,
): { start: ISODate; end: ISODate; approximate: boolean } | null {
  try {
    if (typeof raw !== "string") return null;
    const normalized = raw.replace(/[ \s]+/g, " ").trim();
    if (!normalized) return null;

    const notes: string[] = [];
    const stripped = normalized
      .replace(/\(([^)]*)\)/g, (_, inner: string) => {
        notes.push(inner);
        return " ";
      })
      .replace(/\s+/g, " ")
      .trim();

    if (stripped) {
      const r = parseCore(stripped, contextYear);
      if (r) return r;
    }
    for (const note of notes) {
      const p = parseSide(note);
      if (p && p.k === "season") {
        const y = p.y ?? contextYear;
        if (y === undefined) continue;
        const r = resolve(p, y);
        if (r) return { start: r.start, end: r.end, approximate: true };
      }
    }
    return null;
  } catch {
    return null;
  }
}
