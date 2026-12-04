import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TimelineData } from "../types";

// Scripted Claude responses: each test pushes the turns the model "sends".
const script: unknown[] = [];
const requests: { messages: unknown[] }[] = [];

vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
  const real = await importOriginal<typeof import("@anthropic-ai/sdk")>();
  class FakeAnthropic extends real.default {
    constructor() {
      super({ apiKey: "test" });
    }
    override beta = {
      messages: {
        create: async (params: { messages: unknown[] }) => {
          requests.push({ messages: structuredClone(params.messages) });
          const next = script.shift();
          if (!next) throw new Error("script exhausted");
          return next;
        },
      },
    } as never;
  }
  return { ...real, default: FakeAnthropic };
});

const { explore } = await import("../explore/agent");

const toolTurn = (...uses: { id: string; name: string; input: unknown }[]) => ({
  stop_reason: "tool_use",
  content: uses.map((u) => ({ type: "tool_use", ...u })),
});

const data: TimelineData = {
  tabs: ["Gaming", "Fitness"],
  entries: [
    { id: "g1", tab: "Gaming", title: "LAN", start: "2022-03-05", end: "2022-03-05", approximate: false, rawDate: "", people: ["Sarim K"], fields: [] },
    { id: "g2", tab: "Gaming", title: "Smash", start: "2023-07-01", end: "2023-07-01", approximate: false, rawDate: "", people: ["Sarim K", "Ali"], fields: [] },
    { id: "w1", tab: "Fitness", title: "Walk", start: "2023-04-28", end: "2023-04-28", approximate: false, rawDate: "", people: ["Sarim K"], fields: [] },
  ],
  undated: [],
  semesters: [],
  subcategories: {},
};

const run = (question = "How many gaming events was Sarim at from 2022-2024?") => {
  const status: string[] = [];
  return explore({ data, question, history: [], today: "2026-12-01", onStatus: (t) => status.push(t) }).then((answer) => ({ answer, status }));
};

beforeEach(() => {
  script.length = 0;
  requests.length = 0;
});

describe("explore agent loop", () => {
  it("runs tools, then builds charts from the query results it references", async () => {
    script.push(
      toolTurn({ id: "t1", name: "describe_timeline", input: {} }),
      toolTurn({ id: "t2", name: "query_timeline", input: { tabs: ["Gaming"], people: ["Sarim"], from: "2022", to: "2024", groupBy: "year" } }),
      toolTurn({ id: "t3", name: "answer", input: { text: "**2** gaming events with Sarim.", charts: [{ resultId: "r1", kind: "bar", title: "Gaming with Sarim" }] } }),
    );
    const { answer, status } = await run();
    expect(answer.text).toBe("**2** gaming events with Sarim.");
    expect(answer.charts[0].data.groups.map((g) => [g.key, g.value])).toEqual([
      ["2022", 1],
      ["2023", 1],
      ["2024", 0],
    ]);
    expect(answer.entries.map((e) => e.id)).toEqual(["g2", "g1"]);
    expect(answer.context).toContain("Gaming entries with Sarim K from 2022-01-01 to 2024-12-31 by year");
    expect(status.some((s) => s.startsWith("Counting Gaming entries"))).toBe(true);

    // The describe result reached the model as a tool_result.
    const second = requests[1].messages.at(-1) as { content: { type: string; tool_use_id: string; content: string }[] };
    expect(second.content[0]).toMatchObject({ type: "tool_result", tool_use_id: "t1" });
    expect(JSON.parse(second.content[0].content).tabs[0].name).toBe("Gaming");
  });

  it("sends query errors back to the model so it can retry", async () => {
    script.push(
      toolTurn({ id: "t1", name: "query_timeline", input: { tabs: ["Chess"] } }),
      toolTurn({ id: "t2", name: "answer", input: { text: "No Chess tab.", charts: [] } }),
    );
    const { answer } = await run("How much chess?");
    expect(answer.charts).toEqual([]);
    const reply = requests[1].messages.at(-1) as { content: { is_error?: boolean; content: string }[] };
    expect(reply.content[0].is_error).toBe(true);
    expect(reply.content[0].content).toMatch(/No tab matches "Chess"/);
  });

  it("rejects an answer that references a result that doesn't exist", async () => {
    script.push(
      toolTurn({ id: "t1", name: "answer", input: { text: "5 events", charts: [{ resultId: "r9", kind: "bar", title: "Made up" }] } }),
      toolTurn({ id: "t2", name: "query_timeline", input: { tabs: ["Gaming"] } }),
      toolTurn({ id: "t3", name: "answer", input: { text: "**2** events", charts: [{ resultId: "r1", kind: "stat", title: "Gaming" }] } }),
    );
    const { answer } = await run();
    expect(answer.charts[0].data.total).toBe(2);
    const rejection = requests[1].messages.at(-1) as { content: { is_error?: boolean; content: string }[] };
    expect(rejection.content[0]).toMatchObject({ is_error: true });
    expect(rejection.content[0].content).toMatch(/Unknown resultId/);
  });

  it("reports refusals as a readable error", async () => {
    script.push({ stop_reason: "refusal", content: [] });
    await expect(run()).rejects.toThrow("Claude declined to answer that question.");
  });

  it("accepts a plain-text answer without charts", async () => {
    script.push({ stop_reason: "end_turn", content: [{ type: "text", text: "I can only answer questions about your timeline." }] });
    const { answer } = await run("What's the weather?");
    expect(answer).toMatchObject({ text: "I can only answer questions about your timeline.", charts: [] });
  });
});
