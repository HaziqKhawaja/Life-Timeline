"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { formatRange } from "@/lib/calendarLayout";
import { createSearchIndex, excerpt, highlight, queryTerms, searchIndex, type SearchHit } from "@/lib/search";
import type { Entry, UndatedEntry } from "@/lib/types";
import { PeopleIcon } from "./DayIcons";
import s from "./search.module.css";

interface Props {
  entries: Entry[];
  undated: UndatedEntry[];
  query: string;
  onQueryChange: (q: string) => void;
  colorOf: (tab: string) => string;
  onClose: () => void;
  onPick: (entry: Entry) => void;
}

/** Rendering every hit of a one-letter query would be slow and useless; refine to see more. */
const MAX_SHOWN = 200;

/** Right-hand drawer searching every year's entries (and undated rows) by title, tab, category, notes and people. */
export default function SearchPanel({ entries, undated, query, onQueryChange, colorOf, onClose, onPick }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  // Reset the keyboard cursor whenever the query changes (state adjusted during render, not in an effect).
  const [lastQuery, setLastQuery] = useState(query);
  if (lastQuery !== query) {
    setLastQuery(query);
    setActive(0);
  }

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const deferredQuery = useDeferredValue(query);
  const index = useMemo(() => createSearchIndex(entries, undated), [entries, undated]);
  const terms = useMemo(() => queryTerms(deferredQuery), [deferredQuery]);
  const hits = useMemo(() => searchIndex(index, deferredQuery), [index, deferredQuery]);
  const shown = useMemo(() => hits.slice(0, MAX_SHOWN), [hits]);
  const groups = useMemo(() => {
    const out: { label: string; items: { hit: SearchHit; index: number }[] }[] = [];
    shown.forEach((hit, index) => {
      const label = hit.kind === "entry" ? hit.entry.start.slice(0, 4) : "Undated";
      if (out.at(-1)?.label !== label) out.push({ label, items: [] });
      out.at(-1)!.items.push({ hit, index });
    });
    return out;
  }, [shown]);

  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (hit: SearchHit) => hit.kind === "entry" && onPick(hit.entry);

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (shown.length) setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length);
    } else if (e.key === "Enter" && shown[active]) {
      e.preventDefault();
      pick(shown[active]);
    }
  };

  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className={s.drawer} role="dialog" aria-modal="true" aria-label="Search">
        <div className={s.head}>
          <label className={s.field}>
            <SearchIcon />
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              onKeyDown={onInputKey}
              placeholder="Search titles, categories, notes, people…"
              aria-label="Search all years"
              aria-controls="search-results"
              aria-activedescendant={shown[active] ? `search-hit-${active}` : undefined}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <button className={s.close} onClick={onClose} aria-label="Close search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {terms.length > 0 && (
          <p className={s.count} aria-live="polite">
            {hits.length === 0
              ? "No matches"
              : `${hits.length} ${hits.length === 1 ? "match" : "matches"}${hits.length > MAX_SHOWN ? ` · showing first ${MAX_SHOWN}` : ""}`}
          </p>
        )}

        <div className={s.body} ref={list} id="search-results" role="listbox" aria-label="Results">
          {terms.length === 0 ? (
            <p className={s.hint}>
              Searches every year. Separate words to narrow down, e.g. <em>hike ali</em>.
            </p>
          ) : (
            groups.map((g) => (
              <section key={g.label} role="group" aria-label={g.label}>
                <h3 className={s.year}>{g.label}</h3>
                {g.items.map(({ hit, index }) => (
                  <Result
                    key={index}
                    hit={hit}
                    index={index}
                    active={index === active}
                    terms={terms}
                    color={colorOf(hit.entry.tab)}
                    onHover={() => setActive(index)}
                    onClick={() => pick(hit)}
                  />
                ))}
              </section>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}

function Result({ hit, index, active, terms, color, onHover, onClick }: {
  hit: SearchHit;
  index: number;
  active: boolean;
  terms: string[];
  color: string;
  onHover: () => void;
  onClick: () => void;
}) {
  const { entry, match } = hit;
  const dated = hit.kind === "entry";
  const date = dated ? formatRange(hit.entry) : entry.rawDate ? `“${entry.rawDate}”` : "No date";
  return (
    <div
      id={`search-hit-${index}`}
      data-index={index}
      role="option"
      aria-selected={active}
      aria-disabled={!dated || undefined}
      className={s.hit}
      data-active={active || undefined}
      data-undated={!dated || undefined}
      onMouseMove={onHover}
      onClick={onClick}
      title={dated ? "Open in the calendar" : "No usable date, so it isn’t on the calendar"}
      style={{ "--c": color } as React.CSSProperties}
    >
      <div className={s.hitTop}>
        <i className={s.dot} />
        <span className={s.hitTitle}>
          <Marked text={entry.title} terms={terms} />
        </span>
        <PeopleIcon people={entry.people} />
        <span className={s.date}>{date}</span>
      </div>
      <div className={s.meta}>
        {match && match.label !== "Tab" ? (
          <>
            {entry.tab} · {match.label}: <Marked text={excerpt(match.value, terms)} terms={terms} />
          </>
        ) : (
          <Marked text={entry.tab} terms={terms} />
        )}
      </div>
    </div>
  );
}

function Marked({ text, terms }: { text: string; terms: string[] }) {
  return highlight(text, terms).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>));
}

export function SearchIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  );
}
