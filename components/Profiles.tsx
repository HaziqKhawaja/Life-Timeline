"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { tabColor } from "@/lib/calendarLayout";
import type { PersonSummary } from "@/lib/profiles";
import { fold } from "@/lib/search";
import type { Season } from "@/lib/season";
import HeaderActions from "./HeaderActions";
import NavMenu from "./NavMenu";
import PersonAvatar from "./PersonAvatar";
import SeasonBackdrop from "./SeasonBackdrop";
import s from "./profiles.module.css";

interface Props {
  people: PersonSummary[];
  tabs: string[];
  season: Season;
  source: "google" | "mock";
  canLock: boolean;
}

type Sort = "events" | "name";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function yearsText(p: PersonSummary): string {
  if (p.firstYear === undefined) return "";
  return p.firstYear === p.lastYear ? String(p.firstYear) : `${p.firstYear}–${p.lastYear}`;
}

function Tile({ person, tabs, season }: { person: PersonSummary; tabs: string[]; season: Season }) {
  const counts = [person.events && plural(person.events, "event"), person.courses && plural(person.courses, "course")].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={`/profiles/${person.slug}?season=${season}`} className={s.tile}>
        <PersonAvatar name={person.name} />
        <span className={s.tileName}>{person.name}</span>
        <span className={s.tileMeta}>{counts}</span>
        <span className={s.tileYears}>{yearsText(person)}</span>
        {person.events > 0 && (
          <span className={s.mix} title={person.tabs.map((t) => `${t.tab}: ${t.count}`).join("\n")}>
            {person.tabs.map((t) => (
              <span key={t.tab} style={{ flexGrow: t.count, background: tabColor(tabs, t.tab) }} />
            ))}
          </span>
        )}
      </Link>
    </li>
  );
}

/** Grid of everyone in the timeline; each tile opens that person's profile. */
export default function Profiles({ people, tabs, season, source, canLock }: Props) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("events");

  // The season came in the link (?season=); drop it so the address stays clean.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    const list = q ? people.filter((p) => fold(p.name).includes(q)) : people;
    return sort === "name" ? [...list].sort((a, b) => a.name.localeCompare(b.name)) : list;
  }, [people, query, sort]);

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
        <div className={s.toolbar}>
          <input
            className={s.search}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${people.length} people`}
            aria-label="Search people"
          />
          <div className={s.segmented} role="group" aria-label="Sort">
            <button aria-pressed={sort === "events"} onClick={() => setSort("events")}>
              Most events
            </button>
            <button aria-pressed={sort === "name"} onClick={() => setSort("name")}>
              A–Z
            </button>
          </div>
        </div>

        {people.length === 0 ? (
          <p className={s.empty}>Nobody yet. People come from the People column of each tab and the &ldquo;with&rdquo; part of Uni courses.</p>
        ) : shown.length === 0 ? (
          <p className={s.empty}>No one matches &ldquo;{query}&rdquo;.</p>
        ) : (
          <ul className={s.grid}>
            {shown.map((p) => (
              <Tile key={p.slug} person={p} tabs={tabs} season={season} />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
