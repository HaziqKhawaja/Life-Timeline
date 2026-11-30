import { dayIcons, type DayMarkers } from "@/lib/dayMarkers";
import { dayFitness } from "@/lib/fitness";
import type { Entry } from "@/lib/types";
import s from "./timeline.module.css";

const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

export function BikeIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="5.5" cy="17" r="3.5" />
      <circle cx="18.5" cy="17" r="3.5" />
      <path d="M5.5 17 9 9.5h7.5L18.5 17M9 9.5l3.5 7.5 4-7.5M7.5 6.5H11M15 6h2.5l-1 3.5" />
    </svg>
  );
}

export function RunIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="15" cy="4.5" r="2" fill="currentColor" stroke="none" />
      <path d="M13.5 8 10 13.5l4 2.5-1.5 5.5M10 13.5 7.5 17.5H4M6 10.5 9.5 8h4l2.5 3.5H20" />
    </svg>
  );
}

export function PhotoIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" />
      <circle cx="12" cy="13" r="3.25" />
    </svg>
  );
}

export function SuitcaseIcon() {
  return (
    <svg {...svgProps}>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 12.5h18" />
    </svg>
  );
}

export function BookIcon() {
  return (
    <svg {...svgProps}>
      <path d="M12 6.5C10.5 5.2 8.3 4.5 6 4.5c-1.1 0-2.1.15-3 .45V19c.9-.3 1.9-.45 3-.45 2.3 0 4.5.7 6 2 1.5-1.3 3.7-2 6-2 1.1 0 2.1.15 3 .45V4.95c-.9-.3-1.9-.45-3-.45-2.3 0-4.5.7-6 2zM12 6.5v14" />
    </svg>
  );
}

/** One person. */
function PersonIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6" />
    </svg>
  );
}

/** Two people, for 2–3 others. */
function PairIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="9" cy="8" r="3.25" />
      <path d="M2.5 20c0-3.4 2.9-5.75 6.5-5.75s6.5 2.35 6.5 5.75" />
      <path d="M15.5 4.9a3.25 3.25 0 0 1 0 6.2M18 14.6c2.1.8 3.5 2.8 3.5 5.4" />
    </svg>
  );
}

/** A group of three, for 4+ others. */
function GroupIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="7.5" r="3" />
      <path d="M6.5 20c0-3.1 2.5-5.25 5.5-5.25s5.5 2.15 5.5 5.25" />
      <path d="M6.3 5.6a2.5 2.5 0 0 0 0 4.8M17.7 5.6a2.5 2.5 0 0 1 0 4.8M1.5 18.5c0-2.3 1.4-4 3.5-4.6M22.5 18.5c0-2.3-1.4-4-3.5-4.6" />
    </svg>
  );
}

/** "With Umesh" / "With Umesh, Sarim" / "With 5 people: …" */
export function peopleLabel(people: string[]): string {
  return people.length >= 4 ? `With ${people.length} people: ${people.join(", ")}` : `With ${people.join(", ")}`;
}

/** The figure for a head count: one person, 2–3, or 4+. */
function PeopleGlyph({ count }: { count: number }) {
  return count >= 4 ? <GroupIcon /> : count >= 2 ? <PairIcon /> : <PersonIcon />;
}

/** Who else was there: one person, 2–3 people, or 4+, each with its own icon. Nothing when solo. */
export function PeopleIcon({ people }: { people: string[] | undefined }) {
  if (!people?.length) return null;
  return (
    <span className={s.peopleIcon} title={peopleLabel(people)} role="img" aria-label={peopleLabel(people)}>
      <PeopleGlyph count={people.length} />
    </span>
  );
}

/** One entry's own icons beside its title (photo, people, bike, run), for the enlarged month on wide screens. */
export function EntryIcons({ entry }: { entry: Entry }) {
  const f = dayFitness([entry]);
  const photo = !!entry.media?.length;
  if (!photo && !entry.people?.length && !f.bike && !f.run) return null;
  return (
    <span className={s.entryIcons}>
      {photo && (
        <span className={s.peopleIcon} title="Photos" role="img" aria-label="Photos">
          <PhotoIcon />
        </span>
      )}
      <PeopleIcon people={entry.people} />
      {f.bike && (
        <span className={s.peopleIcon} title="Bike ride" role="img" aria-label="Bike ride">
          <BikeIcon />
        </span>
      )}
      {f.run && (
        <span className={s.peopleIcon} title="Run" role="img" aria-label="Run">
          <RunIcon />
        </span>
      )}
    </span>
  );
}

/**
 * Photo / people / bike / run badges for the top-right corner of a calendar day, in that order.
 * `single` shows only the most important one (the year view's small cells).
 */
export function DayBadges({ markers, single }: { markers: DayMarkers | undefined; single?: boolean }) {
  const all = dayIcons(markers);
  if (!all.length) return null;
  const icons = single ? all.slice(0, 1) : all;
  const label = icons
    .map((k) => (k === "photo" ? "Photos" : k === "people" ? peopleLabel(markers!.people!) : k === "bike" ? "Bike ride" : "Run"))
    .join(" · ");
  return (
    <span className={s.dayBadges} title={label}>
      {icons.map((k) =>
        k === "photo" ? <PhotoIcon key={k} /> : k === "people" ? <PeopleGlyph key={k} count={markers!.people!.length} /> : k === "bike" ? <BikeIcon key={k} /> : <RunIcon key={k} />,
      )}
    </span>
  );
}
