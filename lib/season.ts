export type Season = "winter" | "spring" | "summer" | "autumn";

export const SEASONS: Season[] = ["winter", "spring", "summer", "autumn"];

/** Northern-hemisphere meteorological seasons: Dec–Feb winter, Mar–May spring, Jun–Aug summer, Sep–Nov autumn. */
export function seasonOf(month: number): Season {
  return SEASONS[Math.floor((month % 12) / 3)];
}

/**
 * The season most of the visible months belong to. On a tie, the season of the
 * tied month closest to the viewport centre wins. `visible` is ordered by
 * distance from centre, nearest first. Returns null when nothing is visible.
 */
export function pickSeason(visibleByCentre: number[]): Season | null {
  if (visibleByCentre.length === 0) return null;
  const counts = new Map<Season, number>();
  for (const m of visibleByCentre) {
    const s = seasonOf(m);
    counts.set(s, (counts.get(s) ?? 0) + 1);
  }
  const best = Math.max(...counts.values());
  // Walk from the centre outwards so ties resolve to the nearest month.
  for (const m of visibleByCentre) {
    if (counts.get(seasonOf(m)) === best) return seasonOf(m);
  }
  return null;
}
