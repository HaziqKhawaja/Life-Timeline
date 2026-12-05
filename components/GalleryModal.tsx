"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatRange, MONTH_NAMES } from "@/lib/calendarLayout";
import { mediaUrl } from "@/lib/mediaRef";
import type { Entry } from "@/lib/types";
import { BrokenImageIcon } from "./MonthModal";
import s from "./gallery.module.css";

interface Props {
  year: number;
  /** Entries with images that touch this year, already filtered by tab and people. */
  entries: Entry[];
  colorOf: (tab: string) => string;
  onClose: () => void;
  onPick: (entry: Entry) => void;
}

/** The month an entry shows under in a given year: its start month, or January if it began in an earlier year. */
export function monthInYear(entry: Entry, year: number): number {
  return Number(entry.start.slice(0, 4)) < year ? 1 : Number(entry.start.slice(5, 7));
}

/** Every image from the year, grouped by month; clicking one opens its entry in the calendar. */
export default function GalleryModal({ year, entries, colorOf, onClose, onPick }: Props) {
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialog.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const groups = useMemo(() => {
    const byMonth = new Map<number, Entry[]>();
    for (const e of [...entries].sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title))) {
      const m = monthInYear(e, year);
      byMonth.set(m, [...(byMonth.get(m) ?? []), e]);
    }
    return [...byMonth].sort((a, b) => a[0] - b[0]);
  }, [entries, year]);

  const total = entries.reduce((n, e) => n + (e.media?.length ?? 0), 0);

  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.modal} role="dialog" aria-modal="true" aria-label={`Gallery ${year}`} tabIndex={-1} ref={dialog}>
        <div className={s.head}>
          <h2 className={s.title}>
            Gallery <span>{year}</span>
          </h2>
          <span className={s.count}>
            {total} {total === 1 ? "photo" : "photos"}
          </span>
          <button className={s.close} onClick={onClose} aria-label="Close gallery">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className={s.body}>
          {total === 0 ? (
            <p className={s.empty}>No photos in {year}{entries.length === 0 ? "" : " match the current filters"}.</p>
          ) : (
            groups.map(([month, list]) => (
              <section key={month} className={s.group}>
                <h3 className={s.month}>{MONTH_NAMES[month - 1]}</h3>
                <div className={s.grid}>
                  {list.flatMap((e) =>
                    e.media!.map((m, i) => (
                      <Tile key={`${e.id}-${i}`} src={mediaUrl(m, { thumb: true })} entry={e} color={colorOf(e.tab)} onClick={() => onPick(e)} />
                    )),
                  )}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function Tile({ src, entry, color, onClick }: { src: string; entry: Entry; color: string; onClick: () => void }) {
  const [failed, setFailed] = useState(false);
  const label = `${entry.title} · ${formatRange(entry)}`;
  return (
    <button className={s.tile} onClick={onClick} title={label} aria-label={`Open ${label} in the calendar`} style={{ "--c": color } as React.CSSProperties}>
      {failed ? (
        <span className={s.failed}>
          <BrokenImageIcon />
          Couldn’t load
        </span>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- served by our own auth-gated route
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      )}
      <span className={s.caption}>
        <i />
        <span>{entry.title}</span>
      </span>
    </button>
  );
}
