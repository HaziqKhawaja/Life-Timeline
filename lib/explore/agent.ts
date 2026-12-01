/**
 * The Exploration agent: Claude reads the question, looks up names, runs
 * deterministic queries (lib/explore/query.ts) and picks charts for the results.
 * Every number shown comes from a query result, never from the model's text.
 */
import Anthropic from "@anthropic-ai/sdk";
import type { Entry, ISODate, TimelineData } from "../types";
import { describeTimeline, parseQueryInput, QueryError, runQuery, type QueryResult } from "./query";
import { CHART_KINDS, MAX_CONTEXT, type ChartKind, type ChartSpec, type ExploreAnswer, type ExploreEntry, type ExploreTurn } from "./types";

const MODEL = "claude-opus-5-5";
const MAX_STEPS = 10;
const MAX_LISTED = 100;
const SAMPLE_SIZE = 25;

type MessageParam = Anthropic.Beta.BetaMessageParam;
type ToolResult = Anthropic.Beta.BetaToolResultBlockParam;
type ToolUse = Anthropic.Beta.BetaToolUseBlock;

/** A failure worth showing the user as-is. */
export class ExploreError extends Error {}

const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "describe_timeline",
    description:
      "Lists what the timeline contains: each tab (with entry count, years covered, column names and common categories) and the people who appear, with how many entries each. Call this first whenever the question names a tab, category or person, so you use the exact names.",
    strict: true,
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "query_timeline",
    description: [
      "Filters, groups and counts timeline entries. Returns a resultId, the total, one value per group, and a sample of matching entries.",
      "All filters are optional and combine with AND. Names match loosely, but prefer exact names from describe_timeline.",
      "An entry matches a date range if it overlaps it. With metric 'count', each entry counts once (in the period where it starts); with 'days', the days it covers inside the range are counted and spread over periods.",
      "groupBy 'year'/'month' fills empty periods with 0, so the result is ready to chart over time. splitBy adds a second dimension (e.g. groupBy 'year' + splitBy 'person' to compare people year by year).",
      "Run a separate query for each chart you want to show.",
    ].join(" "),
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        tabs: { type: "array", items: { type: "string" }, description: "Tab names, e.g. [\"Gaming\"]. Omit for every tab." },
        people: { type: "array", items: { type: "string" }, description: "People who were at the event." },
        peopleMatch: { type: "string", enum: ["any", "all"], description: "'any' (default): at least one of the people; 'all': every one of them." },
        text: { type: "string", description: "Words that must all appear somewhere in the row (title, notes, category, any column)." },
        from: { type: "string", description: "Start of range, inclusive: YYYY, YYYY-MM or YYYY-MM-DD." },
        to: { type: "string", description: "End of range, inclusive: YYYY, YYYY-MM or YYYY-MM-DD." },
        groupBy: { type: "string", enum: ["none", "year", "month", "tab", "person", "category"], description: "Default 'none' (a single total)." },
        splitBy: { type: "string", enum: ["none", "tab", "person", "category"], description: "Default 'none'." },
        metric: { type: "string", enum: ["count", "days"], description: "Default 'count'." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "answer",
    description:
      "Gives the final answer to the user. Call it exactly once, at the end. Charts draw the numbers from the query results you reference, so only reference resultIds returned by query_timeline.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        text: {
          type: "string",
          description: "The answer in 1-4 short sentences, leading with the direct answer. Use **bold** for the key number. Mention any assumption you made about the question.",
        },
        charts: {
          type: "array",
          description: "0-3 charts. Use none when a chart would add nothing.",
          items: {
            type: "object",
            properties: {
              resultId: { type: "string" },
              kind: {
                type: "string",
                enum: [...CHART_KINDS],
                description:
                  "bar: values over years or a few months. line: many months or a trend. hbar: ranking people/categories/tabs. donut: share of a whole (≤ 8 parts). stat: one headline number (the result's total).",
              },
              title: { type: "string", description: "Short, specific, e.g. \"Gaming with Sarim per year\"." },
              subtitle: { type: "string", description: "Optional, e.g. the date range." },
            },
            required: ["resultId", "kind", "title"],
            additionalProperties: false,
          },
        },
        listResultId: { type: "string", description: "Which result's entries to list under the answer. Defaults to the first chart's result." },
      },
      required: ["text", "charts"],
      additionalProperties: false,
    },
  },
];

function systemPrompt(today: ISODate): string {
  return [
    "You answer questions about the user's personal life timeline on the Exploration page of their Life Timeline app, and pick charts that show the answer.",
    "The timeline comes from the user's Google Doc: each tab (e.g. Gaming, Fitness, Uni) is a kind of event, and each row is an entry with a date or date range, often with the people who were there, a category and notes.",
    "",
    "How to work:",
    "- Use describe_timeline to find the exact tab, category and people names before querying, unless you already know them from earlier in this conversation.",
    "- Get every number from query_timeline. Never count, add up or estimate from samples yourself; if you need another number, run another query.",
    "- Interpret the question sensibly: \"gaming events\" means entries in the Gaming tab; \"from 2022 - 2024\" means 2022-01-01 to 2024-12-31; \"last year\" is relative to today. If the question is ambiguous, pick the most likely reading and say which one you used.",
    "- Pick charts that make the answer clearer: usually one chart grouped over time (year, or month for a year or less) and, when it adds something, one breakdown (by person, category or tab). A single stat is fine when that's all there is.",
    "- If nothing matches, say so plainly and suggest what does exist (e.g. a similar name).",
    "- Finish by calling answer exactly once. Keep the text short; the charts and the list of entries carry the detail.",
    "",
    `Today is ${today}.`,
  ].join("\n");
}

function toExploreEntry(e: Entry): ExploreEntry {
  return { id: e.id, title: e.title, tab: e.tab, start: e.start, end: e.end, approximate: e.approximate, people: e.people };
}

/** Human-readable summary of a query, for progress updates and follow-up context. */
export function describeQuery(r: QueryResult): string {
  const parts: string[] = [r.applied.tabs.length ? r.applied.tabs.join(" + ") : "all"];
  parts.push("entries");
  if (r.applied.people.length) parts.push(`with ${r.applied.people.join(r.applied.peopleMatch === "all" ? " and " : " or ")}`);
  if (r.applied.text) parts.push(`mentioning "${r.applied.text}"`);
  if (r.applied.from || r.applied.to) parts.push(`from ${r.applied.from ?? "the start"} to ${r.applied.to ?? "now"}`);
  if (r.groupBy !== "none") parts.push(`by ${r.groupBy}`);
  if (r.splitBy !== "none") parts.push(`split by ${r.splitBy}`);
  if (r.metric === "days") parts.push("(days)");
  return parts.join(" ");
}

interface Session {
  data: TimelineData;
  byId: Map<string, Entry>;
  results: Map<string, QueryResult>;
}

function runTool(session: Session, use: ToolUse, onStatus: (text: string) => void): ToolResult {
  const reply = (content: unknown, isError = false): ToolResult => ({
    type: "tool_result",
    tool_use_id: use.id,
    content: typeof content === "string" ? content : JSON.stringify(content),
    ...(isError ? { is_error: true } : {}),
  });

  if (use.name === "describe_timeline") {
    onStatus("Looking at what's in your timeline…");
    return reply(describeTimeline(session.data));
  }

  if (use.name === "query_timeline") {
    try {
      const result = runQuery(session.data.entries, session.data.tabs, parseQueryInput(use.input));
      const resultId = `r${session.results.size + 1}`;
      session.results.set(resultId, result);
      onStatus(`Counting ${describeQuery(result)}…`);
      return reply({
        resultId,
        total: result.total,
        matched: result.matched,
        metric: result.metric,
        groupBy: result.groupBy,
        splitBy: result.splitBy,
        applied: result.applied,
        groups: result.groups.map((g) => (g.split ? { key: g.key, value: g.value, split: g.split } : { key: g.key, value: g.value })),
        notes: result.notes,
        sample: result.entryIds.slice(0, SAMPLE_SIZE).map((id) => {
          const e = session.byId.get(id)!;
          return { title: e.title, tab: e.tab, date: e.start === e.end ? e.start : `${e.start} to ${e.end}`, people: e.people, category: e.category };
        }),
      });
    } catch (err) {
      if (err instanceof QueryError) return reply(`Query error: ${err.message}`, true);
      throw err;
    }
  }

  return reply(`Unknown tool "${use.name}".`, true);
}

/** Validates the answer tool's input; returns the finished answer, or an error message for the model. */
function finalize(session: Session, raw: unknown): ExploreAnswer | string {
  if (typeof raw !== "object" || raw === null) return "answer input must be an object.";
  const input = raw as { text?: unknown; charts?: unknown; listResultId?: unknown };
  if (typeof input.text !== "string" || !input.text.trim()) return '"text" is required.';
  if (!Array.isArray(input.charts)) return '"charts" must be a list.';
  if (input.charts.length > 3) return "Use at most 3 charts.";

  const charts: ChartSpec[] = [];
  const used: string[] = [];
  for (const c of input.charts as { resultId?: unknown; kind?: unknown; title?: unknown; subtitle?: unknown }[]) {
    const result = typeof c.resultId === "string" ? session.results.get(c.resultId) : undefined;
    if (!result) return `Unknown resultId ${JSON.stringify(c.resultId)}. Available: ${[...session.results.keys()].join(", ") || "none - run query_timeline first"}.`;
    if (!CHART_KINDS.includes(c.kind as ChartKind)) return `Chart kind must be one of ${CHART_KINDS.join(", ")}.`;
    if (typeof c.title !== "string" || !c.title.trim()) return "Every chart needs a title.";
    const { groupBy, splitBy, metric, total, matched, groups, splitKeys } = result;
    charts.push({
      kind: c.kind as ChartKind,
      title: c.title.trim(),
      subtitle: typeof c.subtitle === "string" && c.subtitle.trim() ? c.subtitle.trim() : undefined,
      data: { groupBy, splitBy, metric, total, matched, groups, splitKeys },
    });
    used.push(c.resultId as string);
  }

  const listId = typeof input.listResultId === "string" && session.results.has(input.listResultId) ? input.listResultId : (used[0] ?? [...session.results.keys()].at(-1));
  const listed = listId ? session.results.get(listId)! : undefined;
  const entries = (listed?.entryIds ?? []).slice(0, MAX_LISTED).map((id) => toExploreEntry(session.byId.get(id)!));
  const notes = [...new Set(used.flatMap((id) => session.results.get(id)!.notes))];

  const text = input.text.trim();
  const queries = [...new Set(used.length ? used : listId ? [listId] : [])].map((id) => describeQuery(session.results.get(id)!));
  const context = (queries.length ? `${text}\n\n[Queries behind this answer: ${queries.join("; ")}]` : text).slice(0, MAX_CONTEXT);

  return { text, charts, entries, entryCount: listed?.matched ?? 0, notes, context };
}

function userFacingError(err: unknown): ExploreError {
  if (err instanceof ExploreError) return err;
  if (err instanceof Anthropic.AuthenticationError) return new ExploreError("The Anthropic API key is missing or invalid. Set ANTHROPIC_API_KEY.");
  if (err instanceof Anthropic.PermissionDeniedError) return new ExploreError("The Anthropic API key doesn't have access to this model.");
  if (err instanceof Anthropic.RateLimitError) return new ExploreError("Too many requests right now. Try again in a minute.");
  if (err instanceof Anthropic.APIError) return new ExploreError(`The Claude API returned an error (${err.status ?? "network"}). Try again.`);
  if (err instanceof Error && /api key|apiKey|credentials/i.test(err.message)) return new ExploreError("No Anthropic API key is configured. Set ANTHROPIC_API_KEY.");
  return new ExploreError("Something went wrong while exploring. Try again.");
}

export interface ExploreOptions {
  data: TimelineData;
  question: string;
  history: ExploreTurn[];
  today: ISODate;
  onStatus: (text: string) => void;
  signal?: AbortSignal;
}

export async function explore({ data, question, history, today, onStatus, signal }: ExploreOptions): Promise<ExploreAnswer> {
  try {
    const client = new Anthropic();
    const session: Session = { data, byId: new Map(data.entries.map((e) => [e.id, e])), results: new Map() };
    const messages: MessageParam[] = [
      ...history.flatMap((t): MessageParam[] => [
        { role: "user", content: t.question },
        { role: "assistant", content: t.context },
      ]),
      { role: "user", content: question },
    ];

    onStatus("Thinking about your question…");
    for (let step = 0; step < MAX_STEPS; step++) {
      const response = await client.beta.messages.create(
        {
          model: MODEL,
          max_tokens: 16000,
          // On a safety decline, the API retries on a fallback model it picks.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: { effort: "medium" },
          cache_control: { type: "ephemeral" },
          system: systemPrompt(today),
          tools: TOOLS,
          messages,
        },
        { signal },
      );

      if (response.stop_reason === "refusal") throw new ExploreError("Claude declined to answer that question.");
      messages.push({ role: "assistant", content: response.content });
      if (response.stop_reason === "pause_turn") continue;

      const uses = response.content.filter((b): b is ToolUse => b.type === "tool_use");
      if (uses.length === 0) {
        // Answered in plain text without calling `answer`: show it without charts.
        const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
        if (!text) throw new ExploreError("Claude didn't return an answer. Try rephrasing the question.");
        return { text, charts: [], entries: [], entryCount: 0, notes: [], context: text.slice(0, MAX_CONTEXT) };
      }
      if (response.stop_reason === "max_tokens") throw new ExploreError("The answer was cut off. Try a narrower question.");

      // Run the data tools first so an answer in the same turn can reference their results.
      const results: ToolResult[] = uses.filter((u) => u.name !== "answer").map((u) => runTool(session, u, onStatus));
      for (const use of uses.filter((u) => u.name === "answer")) {
        const final = finalize(session, use.input);
        if (typeof final !== "string") return final;
        results.push({ type: "tool_result", tool_use_id: use.id, content: `Answer rejected: ${final}`, is_error: true });
      }
      messages.push({ role: "user", content: results });
    }
    throw new ExploreError("That took too many steps. Try a simpler or more specific question.");
  } catch (err) {
    if (signal?.aborted) throw err;
    if (!(err instanceof ExploreError)) console.error("Exploration failed:", err);
    throw userFacingError(err);
  }
}
