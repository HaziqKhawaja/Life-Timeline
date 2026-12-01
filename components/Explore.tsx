"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MONTH_NAMES, tabColor } from "@/lib/calendarLayout";
import type { Season } from "@/lib/season";
import { MAX_HISTORY, MAX_QUESTION, type ExploreAnswer, type ExploreEntry, type ExploreEvent, type ExploreTurn } from "@/lib/explore/types";
import ExploreChart from "./ExploreChart";
import HeaderActions from "./HeaderActions";
import NavMenu from "./NavMenu";
import SeasonBackdrop from "./SeasonBackdrop";
import s from "./explore.module.css";
import t from "./timeline.module.css";

interface Props {
  tabs: string[];
  suggestions: string[];
  /** Backdrop scene: the one the timeline showed when Exploration was opened. */
  season: Season;
  source: "google" | "mock";
  canLock: boolean;
}

interface Turn {
  id: number;
  question: string;
  status: string[];
  answer?: ExploreAnswer;
  error?: string;
}

const LIST_PREVIEW = 8;

/** "Mar 5, 2022", "Apr 28 – May 3, 2023", with "~" for approximate dates. */
function formatRange(e: ExploreEntry): string {
  const part = (iso: string, withYear: boolean) => `${MONTH_NAMES[Number(iso.slice(5, 7)) - 1].slice(0, 3)} ${Number(iso.slice(8, 10))}${withYear ? `, ${iso.slice(0, 4)}` : ""}`;
  const sameYear = e.start.slice(0, 4) === e.end.slice(0, 4);
  const text = e.start === e.end ? part(e.start, true) : `${part(e.start, !sameYear)} – ${part(e.end, true)}`;
  return e.approximate ? `~${text}` : text;
}

/** Renders **bold** spans; everything else is plain text. */
function RichText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
      )}
    </>
  );
}

function EntryList({ answer, colorOf }: { answer: ExploreAnswer; colorOf: (tab: string) => string }) {
  const [expanded, setExpanded] = useState(false);
  if (!answer.entries.length) return null;
  const shown = expanded ? answer.entries : answer.entries.slice(0, LIST_PREVIEW);
  return (
    <section className={s.entries}>
      <h3 className={s.entriesHead}>
        {answer.entryCount} matching {answer.entryCount === 1 ? "entry" : "entries"}
        {answer.entryCount > answer.entries.length && <span className={s.muted}> · newest {answer.entries.length} listed</span>}
      </h3>
      <ul>
        {shown.map((e) => (
          <li key={e.id}>
            <Link href={`/?entry=${encodeURIComponent(e.id)}`} className={s.entry} title="Open in the timeline">
              <span className={s.dot} style={{ background: colorOf(e.tab) }} />
              <span className={s.entryTitle}>{e.title}</span>
              {e.people?.length ? <span className={s.entryPeople}>{e.people.join(", ")}</span> : null}
              <span className={s.entryDate}>{formatRange(e)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {answer.entries.length > LIST_PREVIEW && (
        <button className={s.more} onClick={() => setExpanded((x) => !x)}>
          {expanded ? "Show fewer" : `Show all ${answer.entries.length}`}
        </button>
      )}
    </section>
  );
}

function TurnView({ turn, colorOf }: { turn: Turn; colorOf: (tab: string) => string }) {
  const pending = !turn.answer && !turn.error;
  return (
    <article className={s.turn}>
      <p className={s.question}>{turn.question}</p>
      {pending && (
        <div className={s.status} aria-live="polite">
          <span className={s.pulse} aria-hidden />
          {turn.status.at(-1) ?? "Starting…"}
        </div>
      )}
      {turn.error && (
        <p className={s.error} role="alert">
          {turn.error}
        </p>
      )}
      {turn.answer && (
        <div className={s.answer}>
          <p className={s.answerText}>
            <RichText text={turn.answer.text} />
          </p>
          {turn.answer.charts.length > 0 && (
            <div className={s.charts} data-count={turn.answer.charts.length}>
              {turn.answer.charts.map((c, i) => (
                <ExploreChart key={i} spec={c} colorOf={colorOf} />
              ))}
            </div>
          )}
          {turn.answer.notes.length > 0 && (
            <ul className={s.notes}>
              {turn.answer.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <EntryList answer={turn.answer} colorOf={colorOf} />
        </div>
      )}
    </article>
  );
}

export default function Explore({ tabs, suggestions, season, source, canLock }: Props) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const feedEnd = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const pending = turns.some((x) => !x.answer && !x.error);
  const colorOf = useCallback((tab: string) => tabColor(tabs, tab), [tabs]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // The season came in the link (?season=); drop it so the address stays clean.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const update = (id: number, fn: (turn: Turn) => Turn) => setTurns((prev) => prev.map((x) => (x.id === id ? fn(x) : x)));

  const ask = async (raw: string) => {
    const question = raw.trim();
    if (!question || pending) return;
    // Follow-ups get earlier answered turns as context; nothing is stored on the server.
    const history: ExploreTurn[] = turns
      .filter((x) => x.answer)
      .slice(-MAX_HISTORY)
      .map((x) => ({ question: x.question, context: x.answer!.context }));
    const id = nextId.current++;
    setTurns((prev) => [...prev, { id, question, status: [] }]);
    setInput("");
    requestAnimationFrame(() => feedEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" }));

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch("/api/explore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, history }),
        signal: controller.signal,
      });
      // Signed-out requests get redirected to the login page (HTML), not an error status.
      if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("ndjson")) {
        const message = res.status === 401 || res.redirected ? "You've been signed out. Reload the page to sign in again." : ((await res.json().catch(() => null))?.error ?? `Request failed (${res.status}).`);
        update(id, (x) => ({ ...x, error: message }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let finished = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as ExploreEvent;
          if (event.type === "status") update(id, (x) => ({ ...x, status: [...x.status, event.text] }));
          else if (event.type === "answer") {
            finished = true;
            update(id, (x) => ({ ...x, answer: event.answer }));
          } else {
            finished = true;
            update(id, (x) => ({ ...x, error: event.message }));
          }
        }
      }
      if (!finished) update(id, (x) => ({ ...x, error: "The connection closed before an answer arrived. Try again." }));
    } catch (err) {
      if (controller.signal.aborted) return;
      console.error(err);
      update(id, (x) => ({ ...x, error: "Couldn't reach the server. Check your connection and try again." }));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      inputRef.current?.focus();
    }
  };

  const reset = () => {
    abortRef.current?.abort();
    setTurns([]);
    setInput("");
    inputRef.current?.focus();
  };

  return (
    <div className={s.page}>
      <SeasonBackdrop season={season} />
      <header className={s.header}>
        <NavMenu season={season} />
        <h1 className={s.title}>Exploration</h1>
        <div className={s.headerActions}>
          <HeaderActions source={source} canLock={canLock} />
        </div>
      </header>

      <main className={s.feed}>
        {turns.length === 0 ? (
          <section className={s.empty}>
            <p className={s.lead}>Ask a question about your timeline and get an answer with charts.</p>
            <div className={s.suggestions}>
              {suggestions.map((q) => (
                <button key={q} className={t.legendChip} onClick={() => ask(q)}>
                  {q}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <>
            {turns.map((turn) => (
              <TurnView key={turn.id} turn={turn} colorOf={colorOf} />
            ))}
            <button className={s.reset} onClick={reset}>
              Start over
            </button>
          </>
        )}
        <div ref={feedEnd} />
      </main>

      <form
        className={s.composer}
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
      >
        <textarea
          ref={inputRef}
          className={s.input}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              ask(input);
            }
          }}
          placeholder={turns.length ? "Ask a follow-up…" : "e.g. How many gaming events was Sarim at from 2022 to 2024?"}
          maxLength={MAX_QUESTION}
          rows={1}
          aria-label="Ask about your timeline"
          autoFocus
        />
        <button className={s.send} disabled={pending || !input.trim()} aria-label="Ask">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </form>
    </div>
  );
}
