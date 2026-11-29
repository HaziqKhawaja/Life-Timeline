"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import s from "./peopleFilter.module.css";

interface Props {
  /** People with at least one event this year, most frequent first. */
  options: { name: string; count: number }[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
}

/** Chip that opens a multi-select list of people; selecting any narrows the calendar to their events. */
export default function PeopleFilter({ options, selected, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    search.current?.focus();
    const onDown = (ev: PointerEvent) => {
      if (!root.current?.contains(ev.target as Node)) setOpen(false);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Selected people stay listed (with 0) after switching to a year they're absent from, so they can be cleared.
  const rows = useMemo(() => {
    const listed = new Set(options.map((o) => o.name));
    const extra = [...selected].filter((n) => !listed.has(n)).map((name) => ({ name, count: 0 }));
    const all = [...options, ...extra];
    const q = query.trim().toLowerCase();
    return q ? all.filter((o) => o.name.toLowerCase().includes(q)) : all;
  }, [options, selected, query]);

  const toggle = (name: string) => {
    const next = new Set(selected);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    onChange(next);
  };

  const names = [...selected];
  const label = names.length === 0 ? "People" : names.length <= 2 ? names.join(", ") : `${names[0]} +${names.length - 1}`;

  return (
    <div className={s.root} ref={root}>
      <button
        className={s.chip}
        data-active={names.length > 0 || undefined}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        title={names.length ? names.join(", ") : "Filter by person"}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
        <span className={s.label}>{label}</span>
        <svg className={s.caret} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {names.length > 0 && (
        <button className={s.clear} onClick={() => onChange(new Set())} aria-label="Clear people filter" title="Clear people filter">
          ×
        </button>
      )}

      {open && (
        <div className={s.panel} id={listId} role="group" aria-label="Filter by person">
          <input
            ref={search}
            className={s.search}
            type="search"
            placeholder="Search people"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {rows.length === 0 ? (
            <p className={s.empty}>{options.length === 0 ? "No people this year" : "No matches"}</p>
          ) : (
            <ul className={s.list}>
              {rows.map((o) => (
                <li key={o.name}>
                  <label className={s.option}>
                    <input type="checkbox" checked={selected.has(o.name)} onChange={() => toggle(o.name)} />
                    <span className={s.name}>{o.name}</span>
                    <span className={s.count}>{o.count}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
