import type { DocBlock, Semester, Term } from "./types";

/** Months (1–12) each term covers. */
export const TERM_MONTHS: Record<Term, [number, number]> = {
  Winter: [1, 4],
  "Spring/Summer": [5, 8],
  Fall: [9, 12],
};

/** Lines that aren't courses (e.g. the internship placeholders). */
const SKIP_LINE = /gigadat internship/i;
/** Semesters left out entirely, as "YYYY Term". */
const SKIP_SEMESTERS = new Set(["2026 Spring/Summer"]);

const YEAR_HEADING = /^(\d{4}):/;
const TERM_HEADING = /^(winter|spring\s*\/\s*summer|fall):?$/i;

/** Words that belong to the name before them ("Ahsan Bhai"), not a separate person. */
const HONORIFIC = /^(bhai|bhaiya|baji|apa|sahab|sb)$/i;

/**
 * Comma-separates the people a course was taken with. Lists already using
 * commas are kept as written; space-only lists ("Umar Saksham Henry") are
 * split into one name per word, keeping honorifics with the name before them.
 */
export function formatWithWhom(text: string): string {
  const t = text.trim();
  if (t.includes(",")) return t;
  const names: string[] = [];
  for (const word of t.split(/\s+/)) {
    if (names.length && HONORIFIC.test(word)) names[names.length - 1] += ` ${word}`;
    else names.push(word);
  }
  return names.join(", ");
}

function toTerm(s: string): Term {
  const t = s.toLowerCase();
  if (t.startsWith("winter")) return "Winter";
  if (t.startsWith("fall")) return "Fall";
  return "Spring/Summer";
}

/**
 * Reads the course list from the Uni tab: paragraphs of "2021: First Year",
 * then "Fall:" style term headings, then one course per line ("CPSC 231 with
 * Umesh, Saksham"). The list ends at the "EVENTS" heading.
 */
export function parseCourses(blocks: DocBlock[]): Semester[] {
  const semesters: Semester[] = [];
  let year: number | undefined;
  let current: Semester | undefined;

  for (const block of blocks) {
    if (block.type !== "paragraph") {
      if (year !== undefined) break;
      continue;
    }
    const text = block.text.trim();
    if (/^events$/i.test(text)) break;
    const y = YEAR_HEADING.exec(text);
    if (y) {
      year = Number(y[1]);
      current = undefined;
      continue;
    }
    if (year === undefined || !text) continue;
    const term = TERM_HEADING.exec(text);
    if (term) {
      current = { year, term: toTerm(term[1]), courses: [] };
      if (!SKIP_SEMESTERS.has(`${year} ${current.term}`)) semesters.push(current);
      continue;
    }
    if (!current || SKIP_LINE.test(text)) continue;
    const [name, ...rest] = text.split(/\s+with\s+/i);
    const withWhom = formatWithWhom(rest.join(" with "));
    current.courses.push({ name: name.trim(), ...(withWhom && { with: withWhom }) });
  }

  return semesters.filter((s) => s.courses.length > 0);
}

/** The semester covering a given month, if it has courses. */
export function semesterFor(semesters: Semester[], year: number, month: number): Semester | undefined {
  return semesters.find((s) => {
    const [from, to] = TERM_MONTHS[s.term];
    return s.year === year && month >= from && month <= to;
  });
}
