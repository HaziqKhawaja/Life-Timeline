/** Dates are ISO calendar strings "YYYY-MM-DD" (no time, no timezone). */
export type ISODate = string;

/**
 * Source-agnostic shape of the Google Doc: each doc tab is a list of blocks in
 * document order. The Google Docs API adapter and the mock data both produce this.
 */
export type DocBlock =
  | { type: "paragraph"; text: string }
  | {
      type: "table";
      rows: string[][];
      /** Images found in each cell, parallel to `rows` (row → cell → images). Omitted when there are none. */
      media?: MediaRef[][][];
    };

/** An image attached to a row: embedded in the doc, linked from Drive, or a mock placeholder. */
export type MediaRef =
  | { kind: "doc"; tabId: string; objectId: string }
  | { kind: "drive"; fileId: string }
  | { kind: "mock"; seed: string };

export interface DocTab {
  title: string;
  blocks: DocBlock[];
}

export interface Entry {
  id: string;
  /** Doc tab title, e.g. "Walking Seasons". */
  tab: string;
  title: string;
  start: ISODate;
  /** Inclusive. Equal to `start` for single-day entries. */
  end: ISODate;
  /** True when the date was coarser than a day (month, season, or year only). */
  approximate: boolean;
  /** The date cell exactly as written. */
  rawDate: string;
  category?: string;
  notes?: string;
  /** Names from the People column, split and cleaned. Omitted when empty. */
  people?: string[];
  /** Every non-empty column of the row, keyed by the header text as written, in column order. */
  fields: { label: string; value: string }[];
  /** Images anywhere in the row. */
  media?: MediaRef[];
  /** Filter subcategories within the tab (Fitness activity, Uni category, game). Omitted for tabs without them. */
  subcategories?: string[];
}

export interface UndatedEntry {
  tab: string;
  title: string;
  rawDate: string;
  people?: string[];
  fields: { label: string; value: string }[];
}

export type Term = "Winter" | "Spring/Summer" | "Fall";

export interface Course {
  /** As written, e.g. "CPSC 471 (Custom Clicks)". */
  name: string;
  /** Who it was taken with, as written. */
  with?: string;
}

export interface Semester {
  year: number;
  term: Term;
  courses: Course[];
}

export interface TimelineData {
  /** Tab titles in document order (defines color assignment). */
  tabs: string[];
  entries: Entry[];
  /** Rows that had content but no parseable date. */
  undated: UndatedEntry[];
  /** Courses from the Uni tab, one per semester that had any. */
  semesters: Semester[];
  /** Subcategories of each tab that has them, in display order. */
  subcategories: Record<string, string[]>;
}
