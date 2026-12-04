"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import pf from "./peopleFilter.module.css";
import s from "./timeline.module.css";

interface Props {
  tab: string;
  color: string;
  count: number;
  /** The tab's subcategories with events this year, in display order. */
  subs: { name: string; count: number }[];
  /** Whether the whole tab is turned off. */
  off: boolean;
  /** Selected subcategories (empty means all shown, like PeopleFilter). */
  selectedSubs: ReadonlySet<string>;
  onToggleTab: () => void;
  onToggleSub: (sub: string) => void;
  onShowAll: () => void;
}

/** Legend chip for a tab with subcategories: the chip toggles the tab, the caret opens an inclusion filter like PeopleFilter. */
export default function TabChip({ tab, color, count, subs, off, selectedSubs, onToggleTab, onToggleSub, onShowAll }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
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

  // Keep selected subcategories listed (with 0) after switching to a year they're absent from, so they can be cleared.
  const rows = useMemo(() => {
    const listed = new Set(subs.map((x) => x.name));
    const extra = [...selectedSubs].filter((n) => !listed.has(n)).map((name) => ({ name, count: 0 }));
    return [...subs, ...extra];
  }, [subs, selectedSubs]);

  const filtered = !off && selectedSubs.size > 0;

  return (
    <div
      className={s.legendItem}
      ref={root}
      data-off={off || undefined}
      data-partial={filtered || undefined}
      style={{ "--c": color } as React.CSSProperties}
    >
      <button
        className={s.legendMain}
        aria-pressed={off ? false : filtered ? "mixed" : true}
        onClick={onToggleTab}
        title={filtered ? `${tab}: ${[...selectedSubs].join(", ")}` : undefined}
      >
        <span className={s.legendSwatch} />
        {tab}
        <span className={s.legendCount}>{count}</span>
      </button>
      <button
        className={s.legendCaret}
        aria-label={`${tab} subcategories`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div className={pf.panel} id={panelId} role="group" aria-label={`${tab} subcategories`}>
          {rows.length === 0 ? (
            <p className={pf.empty}>Nothing in {tab} this year</p>
          ) : (
            <>
              <ul className={pf.list}>
                {rows.map((x) => (
                  <li key={x.name}>
                    <label className={pf.option}>
                      <input type="checkbox" checked={!off && selectedSubs.has(x.name)} onChange={() => onToggleSub(x.name)} style={{ accentColor: color }} />
                      <span className={pf.name}>{x.name}</span>
                      <span className={pf.count}>{x.count}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {(filtered || off) && (
                <button className={s.legendShowAll} onClick={onShowAll}>
                  {off ? "Show all" : "Clear filter"}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
