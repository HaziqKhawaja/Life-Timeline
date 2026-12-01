import { cookies } from "next/headers";
import { AUTH_COOKIE, isValidSession } from "@/lib/auth";
import { explore } from "@/lib/explore/agent";
import { MAX_CONTEXT, MAX_HISTORY, MAX_QUESTION, type ExploreEvent, type ExploreTurn } from "@/lib/explore/types";
import { getTimelineData } from "@/lib/getTimeline";
import { todayISO } from "@/lib/today";

// A question takes a few model round trips.
export const maxDuration = 120;

function parseBody(body: unknown): { question: string; history: ExploreTurn[] } | null {
  if (typeof body !== "object" || body === null) return null;
  const { question, history } = body as { question?: unknown; history?: unknown };
  if (typeof question !== "string" || !question.trim() || question.length > MAX_QUESTION) return null;
  if (history !== undefined && !Array.isArray(history)) return null;
  const turns: ExploreTurn[] = [];
  for (const t of (history ?? []).slice(-MAX_HISTORY)) {
    if (typeof t?.question !== "string" || typeof t?.context !== "string") return null;
    turns.push({ question: t.question.slice(0, MAX_QUESTION), context: t.context.slice(0, MAX_CONTEXT) });
  }
  return { question: question.trim(), history: turns };
}

/** Streams progress and the final answer as newline-delimited JSON (ExploreEvent per line). */
export async function POST(request: Request) {
  // The proxy already gates /api, but check here too in case the matcher ever changes.
  if (!(await isValidSession((await cookies()).get(AUTH_COOKIE)?.value))) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }
  const parsed = parseBody(await request.json().catch(() => null));
  if (!parsed) return Response.json({ error: `Send { question } (up to ${MAX_QUESTION} characters).` }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ExploreEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        const data = await getTimelineData();
        const answer = await explore({ data, ...parsed, today: todayISO(), onStatus: (text) => send({ type: "status", text }), signal: request.signal });
        send({ type: "answer", answer });
      } catch (err) {
        if (!request.signal.aborted) send({ type: "error", message: err instanceof Error ? err.message : "Something went wrong." });
      } finally {
        try {
          controller.close();
        } catch {
          // Already closed because the client went away.
        }
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
