"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, formatRange, WEEKDAYS, type MonthLayout } from "@/lib/calendarLayout";
import { dayMarkers } from "@/lib/dayMarkers";
import { mediaUrl } from "@/lib/mediaRef";
import type { Entry, ISODate, MediaRef } from "@/lib/types";
import { DayBadges } from "./DayIcons";
import { Chevron } from "./Timeline";
import s from "./timeline.module.css";

interface Props {
  layout: MonthLayout;
  title: string;
  today: ISODate;
  colorOf: (tab: string) => string;
  onClose: () => void;
  onNav: (dir: -1 | 1) => void;
  /** Entry to show in the details panel on open (e.g. picked from the gallery). */
  initialEntry?: Entry;
}

type Selection = { kind: "entry"; entry: Entry } | { kind: "day"; day: ISODate } | null;

const MAX_CHIPS = 3;

export default function MonthModal({ layout, title, today, colorOf, onClose, onNav, initialEntry }: Props) {
  const [sel, setSel] = useState<Selection>(initialEntry ? { kind: "entry", entry: initialEntry } : null);
  const [viewer, setViewer] = useState<{ media: MediaRef[]; index: number } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const markers = dayMarkers(layout);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (viewer) {
        const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
        if (e.key === "Escape") setViewer(null);
        else if (step) setViewer({ ...viewer, index: (viewer.index + step + viewer.media.length) % viewer.media.length });
        return;
      }
      if (e.key === "Escape") {
        if (sel) setSel(null);
        else onClose();
      } else if (e.key === "ArrowLeft") onNav(-1);
      else if (e.key === "ArrowRight") onNav(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel, viewer, onClose, onNav]);

  useEffect(() => {
    dialog.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Everything touching the month, for the "Show all" day list.
  const dayEntries = (day: ISODate): Entry[] => {
    const ranges = layout.weeks.flatMap((w) => w.segments.map((sg) => sg.entry)).filter((e) => e.start <= day && e.end >= day);
    return [...new Map([...ranges, ...(layout.singles.get(day) ?? [])].map((e) => [e.id, e])).values()];
  };

  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.modal} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={dialog} data-panel={sel ? true : undefined}>
        <div className={s.modalHead}>
          <button className={s.iconBtn} onClick={() => onNav(-1)} disabled={layout.month === 1} aria-label="Previous month">
            <Chevron dir="left" />
          </button>
          <h2 className={s.modalTitle}>{title}</h2>
          <button className={s.iconBtn} onClick={() => onNav(1)} disabled={layout.month === 12} aria-label="Next month">
            <Chevron dir="right" />
          </button>
          <button className={`${s.iconBtn} ${s.closeBtn}`} onClick={onClose} aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className={s.modalBody}>
          <div className={s.bigCal}>
            <div className={s.bigWeekdays}>
              {WEEKDAYS.map((d, i) => (
                <span key={i}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i] ?? d}</span>
              ))}
            </div>
            {layout.weeks.map((w, wi) => (
              <div key={wi} className={s.bigWeek} style={{ "--lanes": w.laneCount } as React.CSSProperties}>
                {w.days.map((day, di) => {
                  const singles = day ? layout.singles.get(day) ?? [] : [];
                  const overflow = singles.length - MAX_CHIPS;
                  return (
                    <div
                      key={di}
                      className={s.bigDay}
                      data-empty={!day || undefined}
                      data-today={day === today || undefined}
                      data-high-steps={(day && markers.get(day)?.highSteps) || undefined}
                    >
                      {day && (
                        <>
                          <DayBadges markers={markers.get(day)} />
                          <button className={s.bigNum} onClick={() => setSel({ kind: "day", day })} aria-label={`Show all entries on ${formatDate(day)}`}>
                            {Number(day.slice(8))}
                          </button>
                          <div className={s.chips}>
                            {singles.slice(0, overflow > 0 ? MAX_CHIPS - 1 : MAX_CHIPS).map((e) => (
                              <EntryChip key={e.id} entry={e} color={colorOf(e.tab)} active={sel?.kind === "entry" && sel.entry.id === e.id} onClick={() => setSel({ kind: "entry", entry: e })} />
                            ))}
                            {overflow > 0 && (
                              <button className={s.more} onClick={() => setSel({ kind: "day", day })}>
                                +{overflow + 1} more
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
                {w.segments.map((sg) => (
                  <button
                    key={sg.entry.id}
                    className={s.bigBar}
                    data-cl={sg.continuesLeft || undefined}
                    data-cr={sg.continuesRight || undefined}
                    data-approx={sg.entry.approximate || undefined}
                    data-active={(sel?.kind === "entry" && sel.entry.id === sg.entry.id) || undefined}
                    onClick={() => setSel({ kind: "entry", entry: sg.entry })}
                    title={`${sg.entry.title} · ${formatRange(sg.entry)}`}
                    style={
                      {
                        "--c": colorOf(sg.entry.tab),
                        "--lane": sg.lane,
                        left: `calc(${(sg.colStart / 7) * 100}% + 3px)`,
                        width: `calc(${((sg.colEnd - sg.colStart + 1) / 7) * 100}% - 6px)`,
                      } as React.CSSProperties
                    }
                  >
                    {sg.continuesLeft && "‹ "}
                    {sg.entry.title}
                  </button>
                ))}
              </div>
            ))}
          </div>

          {sel && (
            <aside className={s.panel}>
              <button className={`${s.iconBtn} ${s.panelClose}`} onClick={() => setSel(null)} aria-label="Close details">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              {sel.kind === "entry" ? (
                <EntryDetails entry={sel.entry} color={colorOf(sel.entry.tab)} onOpenImage={(index) => setViewer({ media: sel.entry.media!, index })} />
              ) : (
                <>
                  <h3 className={s.panelTitle}>{formatDate(sel.day)}</h3>
                  {dayEntries(sel.day).length === 0 && <p className={s.muted}>Nothing logged.</p>}
                  <ul className={s.dayList}>
                    {dayEntries(sel.day).map((e) => (
                      <li key={e.id}>
                        <EntryChip entry={e} color={colorOf(e.tab)} onClick={() => setSel({ kind: "entry", entry: e })} />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </aside>
          )}
        </div>
      </div>
      {viewer && <ImageViewer viewer={viewer} onIndex={(index) => setViewer({ ...viewer, index })} onClose={() => setViewer(null)} />}
    </div>
  );
}

function EntryChip({ entry, color, active, onClick }: { entry: Entry; color: string; active?: boolean; onClick: () => void }) {
  return (
    <button className={s.chip} data-active={active || undefined} onClick={onClick} style={{ "--c": color } as React.CSSProperties} title={entry.title}>
      <i />
      <span>{entry.title}</span>
    </button>
  );
}

function EntryDetails({ entry, color, onOpenImage }: { entry: Entry; color: string; onOpenImage: (index: number) => void }) {
  return (
    <>
      <span className={s.panelTab} style={{ "--c": color } as React.CSSProperties}>
        <i />
        {entry.tab}
      </span>
      <h3 className={s.panelTitle}>{entry.title}</h3>
      <p className={s.panelDate}>
        {formatRange(entry)}
        {entry.approximate && <span className={s.muted}> (approximate, written as “{entry.rawDate}”)</span>}
      </p>
      {entry.media && entry.media.length > 0 && (
        <div className={s.thumbs}>
          {entry.media.map((m, i) => (
            <Thumb key={mediaUrl(m)} src={mediaUrl(m)} index={i} total={entry.media!.length} onClick={() => onOpenImage(i)} />
          ))}
        </div>
      )}
      <dl className={s.fields}>
        {entry.fields.map((f, i) => (
          <div key={i}>
            <dt>{f.label}</dt>
            <dd>{f.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const LOAD_HINT = "Couldn't load this image. If it's on Google Drive, check it's shared with the app's service account.";

/** A thumbnail that turns into a "couldn't load" tile if the image fails (not shared, not an image, etc.). */
function Thumb({ src, index, total, onClick }: { src: string; index: number; total: number; onClick: () => void }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`${s.thumb} ${s.thumbFailed}`} role="img" aria-label={`Image ${index + 1} of ${total}: ${LOAD_HINT}`} title={LOAD_HINT}>
        <BrokenImageIcon />
        <span>Couldn’t load</span>
      </div>
    );
  }
  return (
    <button className={s.thumb} onClick={onClick} aria-label={`View image ${index + 1} of ${total}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- served by our own auth-gated route */}
      <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
    </button>
  );
}

/** The viewer's image, or a "couldn't load" message in its place. Keyed by src so each image starts fresh. */
function ViewerImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={s.viewerFailed} role="img" aria-label={LOAD_HINT}>
        <BrokenImageIcon size={40} />
        <p>{LOAD_HINT}</p>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- served by our own auth-gated route
  return <img src={src} alt="" onError={() => setFailed(true)} />;
}

export function BrokenImageIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 13V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8" />
      <path d="M3 17v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" />
      <path d="M3 13l4-4 4 4 2-2 3 3" />
      <path d="M3 3l18 18" />
    </svg>
  );
}

function ImageViewer({
  viewer,
  onIndex,
  onClose,
}: {
  viewer: { media: MediaRef[]; index: number };
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const { media, index } = viewer;
  const n = media.length;
  return (
    <div className={s.viewer} role="dialog" aria-label={`Image ${index + 1} of ${n}`} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <ViewerImage key={mediaUrl(media[index])} src={mediaUrl(media[index])} />
      <button className={`${s.iconBtn} ${s.viewerClose}`} onClick={onClose} aria-label="Close image">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      {n > 1 && (
        <>
          <button className={`${s.iconBtn} ${s.viewerPrev}`} onClick={() => onIndex((index - 1 + n) % n)} aria-label="Previous image">
            <Chevron dir="left" />
          </button>
          <button className={`${s.iconBtn} ${s.viewerNext}`} onClick={() => onIndex((index + 1) % n)} aria-label="Next image">
            <Chevron dir="right" />
          </button>
          <span className={s.viewerCount}>
            {index + 1} / {n}
          </span>
        </>
      )}
    </div>
  );
}
