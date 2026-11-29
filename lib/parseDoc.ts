import { parseDateCell } from "./parseDate";
import type { DocTab, Entry, TimelineData, UndatedEntry } from "./types";

type Field = { label: string; value: string };

function clean(cell: unknown): string {
  return String(cell ?? "")
    .trim()
    .replace(/\s*[\r\n\v]+\s*/g, ", ");
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function findCol(headers: string[], pred: (h: string) => boolean): number {
  return headers.findIndex(pred);
}

/** Tabs that are prose (not timeline data) and get no chip: any journal or diary tab. */
const EXCLUDED_TAB = /\b(journal|diary|diaries)\b/i;
/** Display names for tabs, keyed by lowercased doc tab title. */
const TAB_RENAMES: Record<string, string> = { "walking seasons": "Fitness" };

/** Maps a doc tab title to its chip label, or null if the tab should be skipped. */
export function tabLabel(title: string): string | null {
  const key = title.trim().toLowerCase();
  if (EXCLUDED_TAB.test(key)) return null;
  if (TAB_RENAMES[key]) return TAB_RENAMES[key];
  const stripped = title.replace(/\btimelines?\b/gi, "").replace(/\s{2,}/g, " ").replace(/^[\s\-–—:|]+|[\s\-–—:|]+$/g, "");
  if (!stripped) return null;
  return TAB_RENAMES[stripped.toLowerCase()] ?? stripped;
}

/** Chip label of the fitness tab, whose blank titles fall back to an activity name. */
const FITNESS_TAB = "Fitness";

/**
 * Title for a fitness row with a blank title, derived from its other cells:
 * "Bike Ride" if biking/cycling is mentioned, else "Run" if running is, else
 * "N Steps" from a step count. Returns "" when nothing matches.
 */
export function fitnessFallbackTitle(text: string): string {
  if (/\b(bik(e|es|ed|ing)|cycl(e|ed|ing)|bicycl\w*)\b/i.test(text)) return "Bike Ride";
  if (/\b(run|runs|running)\b/i.test(text)) return "Run";
  const m = text.match(/(\d[\d,.]*\s*k?)\s*steps?\b/i);
  if (m) {
    const raw = m[1].replace(/\s+/g, "");
    const n = /^[\d,]+$/.test(raw) ? Number(raw.replace(/,/g, "")).toLocaleString("en-US") : raw;
    return `${n} Steps`;
  }
  return "";
}

export function parseDocTabs(rawTabs: DocTab[]): TimelineData {
  const tabs = rawTabs.flatMap((t) => {
    const title = tabLabel(t.title);
    return title ? [{ ...t, title }] : [];
  });
  const entries: Entry[] = [];
  const undated: UndatedEntry[] = [];
  const usedIds = new Set<string>();
  const tabOrder = [...new Set(tabs.map((t) => t.title))];

  for (const tab of tabs) {
    let ctxYear: number | undefined;

    for (const block of tab.blocks) {
      if (block.type === "paragraph") {
        const t = block.text.trim();
        if (/^\d{4}$/.test(t)) ctxYear = Number(t);
        continue;
      }

      const rows = block.rows.map((r) => r.map(clean));
      let i = 0;
      const isBlank = (r: string[]) => r.every((c) => c === "");
      while (i < rows.length && isBlank(rows[i])) i++;

      let year = ctxYear;
      if (i < rows.length) {
        const nonEmpty = rows[i].filter((c) => c !== "");
        if (nonEmpty.length === 1 && /^\d{4}$/.test(nonEmpty[0])) {
          year = Number(nonEmpty[0]);
          i++;
          while (i < rows.length && isBlank(rows[i])) i++;
        }
      }
      if (i >= rows.length) continue;

      const header = rows[i];
      const lower = header.map((h) => h.toLowerCase());
      const data = rows.slice(i + 1);

      let titleCol = findCol(lower, (h) => /name|title|route|location|show|event/.test(h));
      if (titleCol < 0) titleCol = 0;
      const startCol = findCol(lower, (h) => /\bstart/.test(h));
      const endCol = findCol(lower, (h) => /\bend(s|ed)?\b/.test(h));
      const useSplit = startCol >= 0 && endCol >= 0 && startCol !== endCol;
      const dateCol = useSplit
        ? -1
        : findCol(lower, (h) => /date|season|when|start/.test(h));
      const catCol = findCol(lower, (h) => /category|type/.test(h));
      const notesCol = findCol(lower, (h) => /notes?/.test(h));

      data.forEach((cells, rowIndex) => {
        if (isBlank(cells)) return;
        let title = cells[titleCol] ?? "";
        if (!title && tab.title === FITNESS_TAB) {
          const dateCols = new Set([dateCol, startCol, endCol]);
          title = fitnessFallbackTitle(
            cells.filter((_, c) => c !== titleCol && !dateCols.has(c)).join(" | "),
          );
        }
        let rawDate: string;
        if (useSplit) {
          const s = cells[startCol] ?? "";
          const e = cells[endCol] ?? "";
          rawDate = s && e ? `${s} - ${e}` : s || e;
        } else {
          rawDate = dateCol >= 0 ? (cells[dateCol] ?? "") : "";
        }

        const fields: Field[] = [];
        cells.forEach((value, c) => {
          if (value) fields.push({ label: header[c] || `Column ${c + 1}`, value });
        });

        const parsed = parseDateCell(rawDate, year);
        if (!parsed) {
          if (title) undated.push({ tab: tab.title, title, rawDate, fields });
          return;
        }

        const base = slugify(`${tab.title}-${year ?? "x"}-${rowIndex}`);
        let id = base;
        for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`;
        usedIds.add(id);

        const entry: Entry = {
          id,
          tab: tab.title,
          title: title || "(untitled)",
          start: parsed.start,
          end: parsed.end,
          approximate: parsed.approximate,
          rawDate,
          fields,
        };
        const category = catCol >= 0 ? cells[catCol] : "";
        if (category) entry.category = category;
        const notes = notesCol >= 0 ? cells[notesCol] : "";
        if (notes) entry.notes = notes;
        entries.push(entry);
      });
    }
  }

  const order = (t: string) => tabOrder.indexOf(t);
  entries.sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : order(a.tab) - order(b.tab),
  );

  return { tabs: tabOrder, entries, undated };
}
