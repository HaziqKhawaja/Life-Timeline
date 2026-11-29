"use client";

import { useState } from "react";
import type { UndatedEntry } from "@/lib/types";
import s from "./timeline.module.css";

/** Rows the parser couldn't place on the calendar, so nothing silently disappears. */
export default function UndatedList({ items, colorOf }: { items: UndatedEntry[]; colorOf: (tab: string) => string }) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <div className={s.undated}>
      <button className={s.linkBtn} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {items.length} {items.length === 1 ? "entry" : "entries"} without a usable date {open ? "▴" : "▾"}
      </button>
      {open && (
        <ul className={s.undatedList}>
          {items.map((u, i) => (
            <li key={i}>
              <i style={{ background: colorOf(u.tab) }} />
              <strong>{u.title}</strong>
              <span className={s.muted}>
                {u.tab}
                {u.rawDate ? ` · “${u.rawDate}”` : " · no date"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
