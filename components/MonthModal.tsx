"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatDate, formatRange, isSubtleBar, WEEKDAYS, type MonthLayout, type WeekLayout } from "@/lib/calendarLayout";
import { dayMarkers, isCrowd } from "@/lib/dayMarkers";
import { mediaUrl } from "@/lib/mediaRef";
import type { Entry, ISODate, MediaRef } from "@/lib/types";
import { DayBadges, EntryIcons, PeopleIcon, peopleLabel } from "./DayIcons";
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
  /** Show one week at a time instead of the whole month. */
  weekView: boolean;
  onWeekViewChange: (on: boolean) => void;
  /** In week view, which week to open on when arriving from the neighbouring month. */
  startWeek?: "first" | "last";
  /** Like onNav, but lands on the first/last week of the new month (week view crossing a month edge). */
  onNavWeek: (dir: -1 | 1) => void;
}

type Selection = { kind: "entry"; entry: Entry } | { kind: "day"; day: ISODate } | null;

const MAX_CHIPS = 3;

export default function MonthModal({ layout, title, today, colorOf, onClose, onNav, initialEntry, weekView, onWeekViewChange, startWeek, onNavWeek }: Props) {
  const [sel, setSel] = useState<Selection>(initialEntry ? { kind: "entry", entry: initialEntry } : null);
  const [week, setWeek] = useState(() => initialWeek(layout, today, initialEntry, startWeek));
  const [viewer, setViewer] = useState<{ media: MediaRef[]; index: number } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const markers = dayMarkers(layout);
  const lastWeek = layout.weeks.length - 1;
  const atStart = weekView ? layout.month === 1 && week === 0 : layout.month === 1;
  const atEnd = weekView ? layout.month === 12 && week === lastWeek : layout.month === 12;

  // Month view steps months; week view steps weeks, rolling into the neighbouring month at the edges.
  const step = useCallback(
    (dir: -1 | 1) => {
      if (!weekView) return onNav(dir);
      const next = week + dir;
      if (next >= 0 && next <= lastWeek) setWeek(next);
      else onNavWeek(dir);
    },
    [weekView, week, lastWeek, onNav, onNavWeek],
  );
  const shownWeeks = weekView ? [layout.weeks[week]] : layout.weeks;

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
      } else if (e.key === "ArrowLeft" && !atStart) step(-1);
      else if (e.key === "ArrowRight" && !atEnd) step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel, viewer, onClose, step, atStart, atEnd]);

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
          <button className={s.iconBtn} onClick={() => step(-1)} disabled={atStart} aria-label={weekView ? "Previous week" : "Previous month"}>
            <Chevron dir="left" />
          </button>
          <h2 className={s.modalTitle}>
            {title}
            {weekView && <span className={s.weekRange}>{weekLabel(layout.weeks[week])}</span>}
          </h2>
          <button className={s.iconBtn} onClick={() => step(1)} disabled={atEnd} aria-label={weekView ? "Next week" : "Next month"}>
            <Chevron dir="right" />
          </button>
          <div className={s.viewToggle} role="group" aria-label="Calendar view">
            <button aria-pressed={!weekView} onClick={() => onWeekViewChange(false)}>
              Month
            </button>
            <button aria-pressed={weekView} onClick={() => onWeekViewChange(true)}>
              Week
            </button>
          </div>
          <button className={`${s.iconBtn} ${s.closeBtn}`} onClick={onClose} aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <div className={s.modalBody}>
          <div className={s.bigCal} data-week-view={weekView || undefined}>
            <div className={s.bigWeekdays}>
              {WEEKDAYS.map((d, i) => (
                <span key={i}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i] ?? d}</span>
              ))}
            </div>
            {shownWeeks.map((w, wi) => (
              <div key={wi} className={s.bigWeek} style={{ "--lanes": w.laneCount } as React.CSSProperties}>
                {w.days.map((day, di) => {
                  const singles = day ? layout.singles.get(day) ?? [] : [];
                  const overflow = weekView ? 0 : singles.length - MAX_CHIPS;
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
                            {(overflow > 0 ? singles.slice(0, MAX_CHIPS - 1) : weekView ? singles : singles.slice(0, MAX_CHIPS)).map((e) => (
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
                    data-subtle={isSubtleBar(sg.entry) || undefined}
                    data-active={(sel?.kind === "entry" && sel.entry.id === sg.entry.id) || undefined}
                    data-crowd={isCrowd(sg.entry.people) || undefined}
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
                    <EntryIcons entry={sg.entry} />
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

/** Week to open on: the neighbouring-month edge, the picked entry's week, today's week, or the first. */
function initialWeek(layout: MonthLayout, today: ISODate, entry: Entry | undefined, start: "first" | "last" | undefined): number {
  if (start === "first") return 0;
  if (start === "last") return layout.weeks.length - 1;
  for (const day of [entry?.start, today]) {
    const i = day ? layout.weeks.findIndex((w) => w.days.includes(day)) : -1;
    if (i !== -1) return i;
  }
  // An entry that started in an earlier month: open on the month's first week.
  return 0;
}

/** "Nov 2 – 8" for the in-month days of a week. */
function weekLabel(w: WeekLayout): string {
  const days = w.days.filter((d): d is ISODate => d !== null);
  const [first, last] = [days[0], days[days.length - 1]];
  const mon = formatDate(first).slice(0, 3);
  return first === last ? `${mon} ${Number(first.slice(8))}` : `${mon} ${Number(first.slice(8))} – ${Number(last.slice(8))}`;
}

function EntryChip({ entry, color, active, onClick }: { entry: Entry; color: string; active?: boolean; onClick: () => void }) {
  return (
    <button className={s.chip} data-active={active || undefined} data-crowd={isCrowd(entry.people) || undefined} onClick={onClick} style={{ "--c": color } as React.CSSProperties} title={entry.title}>
      <i />
      <span>{entry.title}</span>
      <EntryIcons entry={entry} />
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
      {entry.people && entry.people.length > 0 && (
        <p className={s.panelPeople}>
          <PeopleIcon people={entry.people} />
          {peopleLabel(entry.people)}
        </p>
      )}
      {entry.media && entry.media.length > 0 && (
        <div className={s.thumbs}>
          {entry.media.map((m, i) => (
            <Thumb key={mediaUrl(m)} src={mediaUrl(m, { thumb: true })} index={i} total={entry.media!.length} onClick={() => onOpenImage(i)} />
          ))}
        </div>
      )}
      <dl className={s.fields}>
        {entry.subcategories && entry.subcategories.length > 0 && (
          <div>
            <dt>Category</dt>
            <dd className={s.catChips}>
              {entry.subcategories.map((sub) => (
                <span key={sub} className={s.catChip} style={{ "--c": color } as React.CSSProperties}>
                  {sub}
                </span>
              ))}
            </dd>
          </div>
        )}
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
