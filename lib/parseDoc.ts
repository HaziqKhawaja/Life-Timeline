import { parseCourses } from "./courses";
import { FITNESS_TAB, fitnessFallbackTitle, formatActivityText } from "./fitness";
import { parseDateCell } from "./parseDate";
import { PEOPLE_HEADER, splitPeople, unifyPeopleSpelling } from "./people";
import { assignSubcategories, parseUniCategories, UNI_TAB } from "./subcategories";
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
      const mediaRows = block.media;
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
      const dataStart = i + 1;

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
      const peopleCol = findCol(lower, (h) => PEOPLE_HEADER.test(h));

      data.forEach((cells, rowIndex) => {
        const media = (mediaRows?.[dataStart + rowIndex] ?? []).flat();
        if (isBlank(cells) && !media.length) return;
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
          if (value) fields.push({ label: header[c] || `Column ${c + 1}`, value: formatActivityText(value) });
        });

        const people = peopleCol >= 0 ? splitPeople(cells[peopleCol] ?? "") : [];

        const parsed = parseDateCell(rawDate, year);
        if (!parsed) {
          if (title) undated.push({ tab: tab.title, title, rawDate, fields, ...(people.length && { people }) });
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
        const notes = notesCol >= 0 ? formatActivityText(cells[notesCol] ?? "") : "";
        if (notes) entry.notes = notes;
        if (people.length) entry.people = people;
        if (media.length) entry.media = media;
        entries.push(entry);
      });
    }
  }

  const order = (t: string) => tabOrder.indexOf(t);
  entries.sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : order(a.tab) - order(b.tab),
  );

  unifyPeopleSpelling([...entries, ...undated]);

  const uniTab = tabs.find((t) => t.title === UNI_TAB);
  const semesters = uniTab ? parseCourses(uniTab.blocks) : [];
  const subcategories = assignSubcategories(entries, uniTab ? parseUniCategories(uniTab.blocks) : []);

  return { tabs: tabOrder, entries, undated, semesters, subcategories };
}
