import type { ISODate } from "../types";
import type { QueryResult } from "./query";

export const CHART_KINDS = ["bar", "line", "hbar", "donut", "stat"] as const;
export type ChartKind = (typeof CHART_KINDS)[number];

/** The numbers a chart draws: exactly what the query engine computed. */
export type ChartData = Pick<QueryResult, "groupBy" | "splitBy" | "metric" | "total" | "matched" | "groups" | "splitKeys">;

export interface ChartSpec {
  kind: ChartKind;
  title: string;
  subtitle?: string;
  data: ChartData;
}

/** Just enough of an Entry to list it and link to it. */
export interface ExploreEntry {
  id: string;
  title: string;
  tab: string;
  start: ISODate;
  end: ISODate;
  approximate: boolean;
  people?: string[];
}

export interface ExploreAnswer {
  text: string;
  charts: ChartSpec[];
  entries: ExploreEntry[];
  /** Matched entries before the list was capped. */
  entryCount: number;
  notes: string[];
  /** Compact record of this turn, sent back with follow-up questions (nothing is stored server-side). */
  context: string;
}

/** One past question and its context, sent with a follow-up. */
export interface ExploreTurn {
  question: string;
  context: string;
}

/** Newline-delimited JSON events streamed by /api/explore. */
export type ExploreEvent = { type: "status"; text: string } | { type: "answer"; answer: ExploreAnswer } | { type: "error"; message: string };

export const MAX_QUESTION = 500;
export const MAX_CONTEXT = 6000;
export const MAX_HISTORY = 6;
