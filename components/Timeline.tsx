"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { layoutMonth, MONTH_NAMES, tabColor } from "@/lib/calendarLayout";
import { semesterFor } from "@/lib/courses";
import { schoolYearLabel } from "@/lib/schoolYear";
import { pickSeason, seasonOf, type Season } from "@/lib/season";
import type { Entry, ISODate, Semester, TimelineData } from "@/lib/types";
import CoursesModal from "./CoursesModal";
import GalleryModal, { monthInYear } from "./GalleryModal";
import HeaderActions from "./HeaderActions";
import MonthMini from "./MonthMini";
import MonthModal from "./MonthModal";
import NavMenu from "./NavMenu";
import PeopleFilter from "./PeopleFilter";
import SearchPanel, { SearchIcon } from "./SearchPanel";
import SeasonBackdrop from "./SeasonBackdrop";
import TabChip from "./TabChip";
import UndatedList from "./UndatedList";
import YearPicker from "./YearPicker";
import g from "./gallery.module.css";
import sp from "./search.module.css";
import s from "./timeline.module.css";

interface Props {
  data: TimelineData;
  initialYear: number;
  /** Entry to open on load (from an Exploration link). */
  initialEntry?: Entry;
  today: ISODate;
  source: "google" | "mock";
  canLock: boolean;
}

export default function Timeline({ data, initialYear, initialEntry, today, source, canLock }: Props) {
  const [year, setYear] = useState(initialYear);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  // Selected subcategories per tab (empty means all shown, like the People filter).
  const [selectedSubs, setSelectedSubs] = useState<Map<string, Set<string>>>(new Map());
  const [people, setPeople] = useState<Set<string>>(new Set());
  const [openMonth, setOpenMonth] = useState<number | null>(initialEntry ? Number(initialEntry.start.slice(5, 7)) : null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Kept while closed so reopening search shows the last query.
  const [searchQuery, setSearchQuery] = useState("");
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const [openSemester, setOpenSemester] = useState<Semester | null>(null);
  const closeCourses = useCallback(() => setOpenSemester(null), []);
  // Entry picked in the gallery, pre-selected when its month opens.
  const [focusEntry, setFocusEntry] = useState<Entry | null>(initialEntry ?? null);
  // Enlarged month shows one week at a time; kept across months and reopenings.
  const [weekView, setWeekView] = useState(false);
  // Week to land on when week view rolls into the neighbouring month.
  const [startWeek, setStartWeek] = useState<"first" | "last" | undefined>();
  const scroller = useRef<HTMLDivElement>(null);
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  // Month nearest the centre of the strip; drives the season backdrop and the school-year subtitle.
  const [focusMonth, setFocusMonth] = useState(() => (initialYear === todayYear ? todayMonth : 1));
  const [season, setSeason] = useState<Season>(() => seasonOf(focusMonth));

  // The backdrop shows the season most of the visible month cards (≥ half on screen) belong to.
  const updateSeason = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const view = el.getBoundingClientRect();
    const centre = (view.left + view.right) / 2;
    const visible: { month: number; dist: number }[] = [];
    Array.from(el.children).forEach((child, i) => {
      const r = child.getBoundingClientRect();
      const overlap = Math.min(r.right, view.right) - Math.max(r.left, view.left);
      if (overlap >= r.width / 2) visible.push({ month: i + 1, dist: Math.abs((r.left + r.right) / 2 - centre) });
    });
    visible.sort((a, b) => a.dist - b.dist);
    const next = pickSeason(visible.map((v) => v.month));
    if (next) setSeason(next);
    if (visible.length) setFocusMonth(visible[0].month);
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const onChange = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateSeason);
    };
    onChange();
    el.addEventListener("scroll", onChange, { passive: true });
    window.addEventListener("resize", onChange);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onChange);
      window.removeEventListener("resize", onChange);
    };
  }, [updateSeason]);

  const [minYear, maxYear] = useMemo(() => {
    let lo = initialYear;
    let hi = initialYear;
    for (const e of data.entries) {
      lo = Math.min(lo, Number(e.start.slice(0, 4)));
      hi = Math.max(hi, Number(e.end.slice(0, 4)));
    }
    return [lo, hi];
  }, [data.entries, initialYear]);

  // Selecting people keeps only entries that include at least one of them.
  const withPeople = useCallback(
    (e: { people?: string[] }) => people.size === 0 || (e.people?.some((p) => people.has(p)) ?? false),
    [people],
  );
  const byPeople = useMemo(() => data.entries.filter(withPeople), [data.entries, withPeople]);
  const matchesSub = useCallback(
    (e: Entry) => {
      const sel = selectedSubs.get(e.tab);
      return !sel?.size || !e.subcategories || e.subcategories.some((sub) => sel.has(sub));
    },
    [selectedSubs],
  );
  const visible = useMemo(
    () => byPeople.filter((e) => !hidden.has(e.tab) && matchesSub(e)),
    [byPeople, hidden, matchesSub],
  );
  const undated = useMemo(() => data.undated.filter(withPeople), [data.undated, withPeople]);

  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const countsByTab = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of byPeople) {
      if (e.start <= yearEnd && e.end >= yearStart && matchesSub(e)) {
        counts.set(e.tab, (counts.get(e.tab) ?? 0) + 1);
      }
    }
    return counts;
  }, [byPeople, yearStart, yearEnd, matchesSub]);

  // Subcategories with events this year, per tab, in display order with counts.
  const subsByTab = useMemo(() => {
    const counts = new Map<string, Map<string, number>>();
    for (const e of byPeople) {
      if (!e.subcategories || e.start > yearEnd || e.end < yearStart) continue;
      const tabCounts = counts.get(e.tab) ?? new Map<string, number>();
      for (const sub of e.subcategories) tabCounts.set(sub, (tabCounts.get(sub) ?? 0) + 1);
      counts.set(e.tab, tabCounts);
    }
    const out = new Map<string, { name: string; count: number }[]>();
    for (const [tab, order] of Object.entries(data.subcategories)) {
      const tabCounts = counts.get(tab);
      out.set(tab, order.flatMap((name) => (tabCounts?.get(name) ? [{ name, count: tabCounts.get(name)! }] : [])));
    }
    return out;
  }, [byPeople, data.subcategories, yearStart, yearEnd]);

  // Everyone with an event this year (any tab), most frequent first.
  const peopleOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of data.entries) {
      if (e.start > yearEnd || e.end < yearStart) continue;
      for (const p of e.people ?? []) counts.set(p, (counts.get(p) ?? 0) + 1);
    }
    return [...counts]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [data.entries, yearStart, yearEnd]);

  // Visible entries touching the selected year, filtered once before laying out the 12 months.
  const visibleInYear = useMemo(
    () => visible.filter((e) => e.start <= yearEnd && e.end >= yearStart),
    [visible, yearStart, yearEnd],
  );

  // Entries with images this year, respecting the tab and people filters.
  const galleryEntries = useMemo(
    () => visibleInYear.filter((e) => e.media?.length),
    [visibleInYear],
  );
  const photoCount = galleryEntries.reduce((n, e) => n + e.media!.length, 0);
  const closeGallery = useCallback(() => setGalleryOpen(false), []);

  const months = useMemo(
    () => Array.from({ length: 12 }, (_, i) => layoutMonth(year, i + 1, visibleInYear)),
    [year, visibleInYear],
  );
  const colorOf = useCallback((tab: string) => tabColor(data.tabs, tab), [data.tabs]);

  // On year change, jump to the current month when viewing this year, else to January.
  // Instant on first render, smooth afterwards.
  const firstScroll = useRef(true);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const target = year === todayYear ? (el.children[todayMonth - 1] as HTMLElement | undefined) : undefined;
    const left = target ? target.offsetLeft - el.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft) : 0;
    el.scrollTo({ left, behavior: firstScroll.current ? "instant" : "smooth" });
    firstScroll.current = false;
    // If the scroll position doesn't change, no scroll event fires; re-check anyway.
    const frame = requestAnimationFrame(updateSeason);
    return () => cancelAnimationFrame(frame);
  }, [year, todayYear, todayMonth, updateSeason]);

  // Vertical mouse-wheel scrolls the month strip sideways.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      if (Math.abs(ev.deltaX) > Math.abs(ev.deltaY) || ev.ctrlKey) return;
      const atStart = el.scrollLeft <= 0 && ev.deltaY < 0;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 && ev.deltaY > 0;
      if (atStart || atEnd) return;
      ev.preventDefault();
      el.scrollBy({ left: ev.deltaY * 1.2 });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const scrollByCards = (dir: number) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: "smooth" });
  };

  // ←/→ or J/L scroll the months; with Shift they change the year.
  // Disabled while a modal is open, since the month modal uses the arrows itself.
  useEffect(() => {
    if (openMonth !== null || galleryOpen || openSemester || searchOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.metaKey || ev.ctrlKey || ev.altKey || (ev.repeat && ev.shiftKey)) return;
      const t = ev.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const dir = ev.code === "ArrowLeft" || ev.code === "KeyJ" ? -1 : ev.code === "ArrowRight" || ev.code === "KeyL" ? 1 : 0;
      if (!dir) return;
      ev.preventDefault();
      if (ev.shiftKey) setYear((y) => Math.min(maxYear, Math.max(minYear, y + dir)));
      else scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: "smooth" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openMonth, galleryOpen, openSemester, searchOpen, minYear, maxYear]);

  // "/" or ⌘K / Ctrl+K opens search from the calendar.
  useEffect(() => {
    if (openMonth !== null || galleryOpen || openSemester || searchOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      const t = ev.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      const cmdK = (ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k";
      if (cmdK || (ev.key === "/" && !typing && !ev.metaKey && !ev.ctrlKey && !ev.altKey)) {
        ev.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openMonth, galleryOpen, openSemester, searchOpen]);

  const toggleTab = (tab: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(tab)) next.delete(tab);
      else next.add(tab);
      return next;
    });

  const setTabSubs = (tab: string, subs: Set<string>) =>
    setSelectedSubs((prev) => {
      const next = new Map(prev);
      if (subs.size) next.set(tab, subs);
      else next.delete(tab);
      return next;
    });

  const showTab = (tab: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      next.delete(tab);
      return next;
    });
    setTabSubs(tab, new Set());
  };

  // Chip with subcategories: unfiltered & on → off; off or filtered → all on.
  const toggleSubTab = (tab: string) => {
    if (!hidden.has(tab) && !selectedSubs.get(tab)?.size) {
      toggleTab(tab);
      setTabSubs(tab, new Set());
    } else showTab(tab);
  };

  // Selecting subcategories narrows the tab; ticking one while the tab is off turns it on for just that subcategory.
  const toggleSub = (tab: string, sub: string) => {
    if (hidden.has(tab)) {
      showTab(tab);
      setTabSubs(tab, new Set([sub]));
      return;
    }
    const next = new Set(selectedSubs.get(tab));
    if (next.has(sub)) next.delete(sub);
    else next.add(sub);
    setTabSubs(tab, next);
  };

  // Search and ?entry= links ignore the filters, so make sure the entry is visible before opening its month.
  const openEntry = (entry: Entry) => {
    setSearchOpen(false);
    if (hidden.has(entry.tab)) toggleTab(entry.tab);
    if (!matchesSub(entry)) setTabSubs(entry.tab, new Set());
    if (!withPeople(entry)) setPeople(new Set());
    setYear(Number(entry.start.slice(0, 4)));
    setFocusEntry(entry);
    setOpenMonth(Number(entry.start.slice(5, 7)));
  };

  // ?entry=<id> (links from Exploration and Profiles). With cacheComponents this page stays mounted
  // in the background, so a later link arrives as a new prop rather than a fresh mount: open it here,
  // not just in the initial state. Then drop ?entry= so a reload shows the normal view.
  const [linkedEntry, setLinkedEntry] = useState(initialEntry);
  if (initialEntry !== linkedEntry) {
    setLinkedEntry(initialEntry);
    if (initialEntry) openEntry(initialEntry);
  }
  useEffect(() => {
    if (initialEntry) window.history.replaceState(null, "", "/");
  }, [initialEntry]);

  return (
    <div className={s.page}>
      <SeasonBackdrop season={season} />
      <header className={s.header}>
        <NavMenu season={season} />
        <button
          className={`${s.iconBtn} ${sp.trigger}`}
          onClick={() => setSearchOpen(true)}
          aria-label="Search all years"
          title="Search (/)"
        >
          <SearchIcon />
        </button>
        <div className={s.yearNav}>
          <button className={s.yearArrow} onClick={() => setYear((y) => y - 1)} disabled={year <= minYear} aria-label="Previous year">
            <Chevron dir="left" />
          </button>
          <div className={s.yearTitle}>
            <YearPicker year={year} minYear={minYear} maxYear={maxYear} onChange={setYear} />
            <p className={s.schoolYear}>{schoolYearLabel(year, focusMonth)}</p>
          </div>
          <button className={s.yearArrow} onClick={() => setYear((y) => y + 1)} disabled={year >= maxYear} aria-label="Next year">
            <Chevron dir="right" />
          </button>
        </div>

        <div className={s.legend} role="group" aria-label="Show or hide tabs">
          {data.tabs.map((tab) => {
            const count = countsByTab.get(tab) ?? 0;
            const subs = subsByTab.get(tab) ?? [];
            const activeSubs = selectedSubs.get(tab) ?? NO_SUBS;
            if (count === 0 && !(activeSubs.size > 0 && subs.length > 0)) return null;
            const off = hidden.has(tab);
            if (data.subcategories[tab]) {
              return (
                <TabChip
                  key={tab}
                  tab={tab}
                  color={colorOf(tab)}
                  count={count}
                  subs={subs}
                  off={off}
                  selectedSubs={activeSubs}
                  onToggleTab={() => toggleSubTab(tab)}
                  onToggleSub={(sub) => toggleSub(tab, sub)}
                  onShowAll={() => showTab(tab)}
                />
              );
            }
            return (
              <button
                key={tab}
                className={s.legendChip}
                data-off={off || undefined}
                aria-pressed={!off}
                onClick={() => toggleTab(tab)}
                style={{ "--c": colorOf(tab) } as React.CSSProperties}
              >
                <span className={s.legendSwatch} />
                {tab}
                <span className={s.legendCount}>{count}</span>
              </button>
            );
          })}
          <PeopleFilter options={peopleOptions} selected={people} onChange={setPeople} />
          <HeaderActions source={source} canLock={canLock} />
        </div>
      </header>

      <div className={s.stripWrap}>
        <button className={`${s.stripArrow} ${s.stripArrowLeft}`} onClick={() => scrollByCards(-1)} aria-label="Scroll months left">
          <Chevron dir="left" />
        </button>
        <div className={s.strip} ref={scroller}>
          {months.map((m) => {
            const semester = semesterFor(data.semesters, year, m.month);
            return (
              <MonthMini
                key={m.month}
                layout={m}
                today={today}
                colorOf={colorOf}
                onOpen={setOpenMonth}
                semester={semester}
                onOpenCourses={setOpenSemester}
              />
            );
          })}
        </div>
        <button className={`${s.stripArrow} ${s.stripArrowRight}`} onClick={() => scrollByCards(1)} aria-label="Scroll months right">
          <Chevron dir="right" />
        </button>
      </div>

      <footer className={s.footer}>
        <UndatedList items={undated} colorOf={colorOf} />
      </footer>

      <button className={g.fab} onClick={() => setGalleryOpen(true)} aria-label={`Open gallery: ${photoCount} photos in ${year}`}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="9" cy="9" r="2" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
        Gallery
        <span className={g.fabCount}>{photoCount}</span>
      </button>

      {galleryOpen && (
        <GalleryModal
          year={year}
          entries={galleryEntries}
          colorOf={colorOf}
          onClose={closeGallery}
          onPick={(entry) => {
            setGalleryOpen(false);
            setFocusEntry(entry);
            setOpenMonth(monthInYear(entry, year));
          }}
        />
      )}

      {searchOpen && (
        <SearchPanel
          entries={data.entries}
          undated={data.undated}
          query={searchQuery}
          onQueryChange={setSearchQuery}
          colorOf={colorOf}
          onClose={closeSearch}
          onPick={openEntry}
        />
      )}

      {openSemester && <CoursesModal semester={openSemester} onClose={closeCourses} />}

      {openMonth !== null && (
        <MonthModal
          key={`${year}-${openMonth}`}
          layout={months[openMonth - 1]}
          today={today}
          colorOf={colorOf}
          initialEntry={focusEntry ?? undefined}
          weekView={weekView}
          onWeekViewChange={setWeekView}
          startWeek={startWeek}
          onClose={() => {
            setOpenMonth(null);
            setFocusEntry(null);
            setStartWeek(undefined);
          }}
          onNav={(dir) => {
            setFocusEntry(null);
            setStartWeek(undefined);
            const next = openMonth + dir;
            if (next >= 1 && next <= 12) setOpenMonth(next);
          }}
          onNavWeek={(dir) => {
            setFocusEntry(null);
            const next = openMonth + dir;
            if (next < 1 || next > 12) return;
            setStartWeek(dir === 1 ? "first" : "last");
            setOpenMonth(next);
          }}
          title={`${MONTH_NAMES[openMonth - 1]} ${year}`}
        />
      )}
    </div>
  );
}

const NO_SUBS: ReadonlySet<string> = new Set();

export function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "left" ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
    </svg>
  );
}
