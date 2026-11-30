"use client";

import { useEffect, useId, useRef, useState } from "react";
import s from "./yearPicker.module.css";

interface Props {
  year: number;
  minYear: number;
  maxYear: number;
  onChange: (year: number) => void;
}

/** The big year heading; clicking it opens a list of every year to jump to. */
export default function YearPicker({ year, minYear, maxYear, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => maxYear - i);

  useEffect(() => {
    if (!open) return;
    // Start on the current year, scrolled into view.
    const current = list.current?.querySelector<HTMLButtonElement>("[aria-current]");
    current?.focus();
    current?.scrollIntoView({ block: "nearest" });

    const onDown = (ev: PointerEvent) => {
      if (!root.current?.contains(ev.target as Node)) setOpen(false);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
        return;
      }
      if (ev.key !== "ArrowDown" && ev.key !== "ArrowUp") return;
      ev.preventDefault();
      const items = Array.from(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = items[Math.min(items.length - 1, Math.max(0, i + (ev.key === "ArrowDown" ? 1 : -1)))];
      next?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={s.root} ref={root}>
      <h1 className={s.year}>
        <button
          ref={trigger}
          className={s.trigger}
          aria-haspopup="true"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${year}, choose year`}
          onClick={() => setOpen((o) => !o)}
        >
          {year}
          <svg className={s.caret} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </h1>

      {open && (
        <ul className={s.panel} id={listId} ref={list} aria-label="Years">
          {years.map((y) => (
            <li key={y}>
              <button
                className={s.option}
                aria-current={y === year || undefined}
                onClick={() => {
                  onChange(y);
                  setOpen(false);
                  trigger.current?.focus();
                }}
              >
                {y}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
