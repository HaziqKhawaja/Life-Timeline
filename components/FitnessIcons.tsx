import type { DayFitness } from "@/lib/fitness";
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

/** Bike / run badges for the top-right corner of a calendar day. */
export function DayBadges({ fitness }: { fitness: DayFitness | undefined }) {
  if (!fitness || (!fitness.bike && !fitness.run)) return null;
  const label = [fitness.bike && "Bike ride", fitness.run && "Run"].filter(Boolean).join(", ");
  return (
    <span className={s.dayBadges} title={label}>
      {fitness.bike && <BikeIcon />}
      {fitness.run && <RunIcon />}
    </span>
  );
}
