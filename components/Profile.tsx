"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { tabColor } from "@/lib/calendarLayout";
import { formatDay, formatRange } from "@/lib/formatDate";
import { profileStats, type ProfileData, type ProfileEntry } from "@/lib/profiles";
import type { Season } from "@/lib/season";
import ExploreChart from "./ExploreChart";
import HeaderActions from "./HeaderActions";
import NavMenu from "./NavMenu";
import PersonAvatar from "./PersonAvatar";
import SeasonBackdrop from "./SeasonBackdrop";
import e from "./explore.module.css";
import s from "./profiles.module.css";

interface Props {
  profile: ProfileData;
  /** From ?year=; null means all years. */
  initialYear: number | null;
  season: Season;
  source: "google" | "mock";
  canLock: boolean;
}

const LIST_PREVIEW = 10;
const COMPANIONS_PREVIEW = 12;

const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, word: string) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;

/** "3 years, 2 months", "5 weeks", "9 days". */
function duration(days: number): string {
  if (days >= 365) {
    const y = Math.floor(days / 365);
    const m = Math.floor((days % 365) / 30);
    return m ? `${plural(y, "year")}, ${plural(m, "month")}` : plural(y, "year");
  }
  if (days >= 60) return plural(Math.round(days / 30.4), "month");
  if (days >= 14) return plural(Math.round(days / 7), "week");
  return plural(days, "day");
}

function StatTile({ label, value, detail, title }: { label: string; value: string; detail?: React.ReactNode; title?: string }) {
  return (
    <div className={s.statTile} title={title}>
      <span className={s.statLabel}>{label}</span>
      <span className={s.statValue}>{value}</span>
      {detail && <span className={s.statDetail}>{detail}</span>}
    </div>
  );
}

function EventStat({ label, entry }: { label: string; entry?: ProfileEntry }) {
  if (!entry) return <StatTile label={label} value="—" />;
  return (
    <StatTile
      label={label}
      value={formatRange({ ...entry, end: entry.start })}
      detail={
        <Link href={`/?entry=${encodeURIComponent(entry.id)}`} className={s.statLink} title="Open in the timeline">
          {entry.title}
        </Link>
      }
    />
  );
}

function EventList({ entries, colorOf, label }: { entries: ProfileEntry[]; colorOf: (tab: string) => string; label: string }) {
  const [expanded, setExpanded] = useState(false);
  if (!entries.length) return null;
  const shown = expanded ? entries : entries.slice(0, LIST_PREVIEW);
  return (
    <section className={e.entries}>
      <h2 className={s.sectionHead}>{label}</h2>
      <ul>
        {shown.map((x) => (
          <li key={x.id}>
            <Link href={`/?entry=${encodeURIComponent(x.id)}`} className={e.entry} title="Open in the timeline">
              <span className={e.dot} style={{ background: colorOf(x.tab) }} />
              <span className={e.entryTitle}>{x.title}</span>
              <span className={e.entryPeople}>{x.tab}</span>
              <span className={e.entryDate}>{formatRange(x)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {entries.length > LIST_PREVIEW && (
        <button className={e.more} onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show fewer" : `Show all ${entries.length}`}
        </button>
      )}
    </section>
  );
}

/** One person's stats, for all years or a single year. */
export default function Profile({ profile, initialYear, season, source, canLock }: Props) {
  const [year, setYear] = useState<number | null>(initialYear);
  const [allCompanions, setAllCompanions] = useState(false);
  const colorOf = useCallback((tab: string) => tabColor(profile.tabs, tab), [profile.tabs]);
  const stats = useMemo(() => profileStats(profile, year), [profile, year]);

  // Keep ?year= in the address so a reload or shared link opens the same view; drop ?season=.
  useEffect(() => {
    const url = year === null ? window.location.pathname : `${window.location.pathname}?year=${year}`;
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, "", url);
  }, [year]);

  const period = year === null ? "all years" : String(year);
  const firstYear = profile.years[0];
  const lastYear = profile.years.at(-1);
  const span = firstYear === undefined ? "" : firstYear === lastYear ? `In ${firstYear}` : `${firstYear}–${lastYear}`;
  const companions = allCompanions ? stats.companions : stats.companions.slice(0, COMPANIONS_PREVIEW);

  return (
    <div className={s.page}>
      <SeasonBackdrop season={season} />
      <header className={s.header}>
        <NavMenu season={season} />
        <h1 className={s.title}>Profiles</h1>
        <div className={s.headerActions}>
          <HeaderActions source={source} canLock={canLock} />
        </div>
      </header>

      <main className={s.main}>
        <Link href={`/profiles?season=${season}`} className={s.back}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M15 18l-6-6 6-6" />
          </svg>
          All people
        </Link>

        <section className={s.hero}>
          <PersonAvatar name={profile.name} size={84} />
          <div className={s.heroText}>
            <h2 className={s.heroName}>{profile.name}</h2>
            <p className={s.heroMeta}>
              {[span, profile.entries.length || !profile.courses.length ? plural(profile.entries.length, "event") : "", profile.courses.length ? plural(profile.courses.length, "course") : ""].filter(Boolean).join(" · ")}
            </p>
          </div>
        </section>

        <div className={s.years} role="group" aria-label="Year">
          <button className={s.yearChip} aria-pressed={year === null} onClick={() => setYear(null)}>
            All years
          </button>
          {profile.years.map((y) => (
            <button key={y} className={s.yearChip} aria-pressed={year === y} onClick={() => setYear(y)}>
              {y}
            </button>
          ))}
        </div>

        {stats.events === 0 ? (
          <p className={s.panelNote}>No events with {profile.name} in {period}.</p>
        ) : (
          <>
            <div className={s.stats}>
              <StatTile label="Events" value={fmt(stats.events)} />
              <StatTile
                label="Days together"
                value={`${stats.approximateEvents ? "~" : ""}${fmt(stats.days)}`}
                detail={stats.approximateEvents ? `${plural(stats.approximateEvents, "event")} with rough dates` : undefined}
                title="Distinct days covered by these events; overlapping events count once."
              />
              <EventStat label="First seen" entry={stats.first} />
              <EventStat label="Most recent" entry={stats.last} />
              <StatTile
                label="Longest gap"
                value={stats.longestGap ? duration(stats.longestGap.days) : "—"}
                detail={stats.longestGap ? `${formatDay(stats.longestGap.from)} → ${formatDay(stats.longestGap.to)}` : stats.events === 1 ? "Only one event" : "No gaps"}
              />
            </div>

            <div className={s.charts}>
              <div className={s.wide}>
                <ExploreChart
                  spec={{ kind: "bar", title: year === null ? "Events per year" : `Events per month in ${year}`, subtitle: "Stacked by tab", data: stats.trend }}
                  colorOf={colorOf}
                />
              </div>
              <ExploreChart spec={{ kind: "donut", title: "By tab", subtitle: period === "all years" ? "All years" : period, data: stats.byTab }} colorOf={colorOf} />
              {stats.hasCategories && (
                <ExploreChart spec={{ kind: "hbar", title: "By category", subtitle: "Coloured by tab", data: stats.byCategory }} colorOf={colorOf} />
              )}
            </div>

            {stats.companions.length > 0 && (
              <section className={s.section}>
                <h2 className={s.sectionHead}>Often with</h2>
                <ul className={s.companions}>
                  {companions.map((c) => (
                    <li key={c.name}>
                      {c.slug ? (
                        <Link href={`/profiles/${c.slug}?season=${season}`} className={s.companion}>
                          <PersonAvatar name={c.name} size={26} />
                          {c.name}
                          <span className={s.companionCount}>{c.count}</span>
                        </Link>
                      ) : (
                        <span className={s.companion}>
                          <PersonAvatar name={c.name} size={26} />
                          {c.name}
                          <span className={s.companionCount}>{c.count}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {stats.companions.length > COMPANIONS_PREVIEW && (
                  <button className={e.more} onClick={() => setAllCompanions((v) => !v)}>
                    {allCompanions ? "Show fewer" : `Show all ${stats.companions.length}`}
                  </button>
                )}
              </section>
            )}
          </>
        )}

        {stats.courses.length > 0 && (
          <section className={s.section}>
            <h2 className={s.sectionHead}>Courses together</h2>
            <ul className={s.courses}>
              {stats.courses.map((c, i) => (
                <li key={`${c.year}-${c.term}-${c.name}-${i}`}>
                  <span className={s.courseName}>{c.name}</span>
                  <span className={s.courseTerm}>
                    {c.term} {c.year}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <EventList key={period} entries={stats.entries} colorOf={colorOf} label={`${plural(stats.entries.length, "event")} · ${period}`} />
      </main>
    </div>
  );
}
