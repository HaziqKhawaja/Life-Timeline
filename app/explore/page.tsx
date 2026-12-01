import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Explore from "@/components/Explore";
import { authMode } from "@/lib/auth";
import { buildSuggestions } from "@/lib/explore/suggestions";
import { getTimelineData, type TimelineResult } from "@/lib/getTimeline";
import { SEASONS, seasonOf, type Season } from "@/lib/season";
import { todayISO } from "@/lib/today";
import s from "@/components/timeline.module.css";

export const metadata: Metadata = { title: "Exploration · Life Timeline" };

async function ExploreLoader({ searchParams }: { searchParams: PageProps<"/explore">["searchParams"] }) {
  await connection();
  let data: TimelineResult;
  try {
    data = await getTimelineData();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Failed to load timeline:", message);
    return (
      <div className={s.loadError} role="alert">
        <h1>Couldn&apos;t load the Google Doc</h1>
        <pre>{message}</pre>
        <p className={s.muted}>See docs/google-setup.md, then reload.</p>
      </div>
    );
  }
  const today = todayISO();
  // Keep the backdrop the timeline was showing (passed by the menu); otherwise use today's season.
  const { season: param } = await searchParams;
  const season = SEASONS.includes(param as Season) ? (param as Season) : seasonOf(Number(today.slice(5, 7)));
  const suggestions = buildSuggestions(data, Number(today.slice(0, 4)));
  return <Explore tabs={data.tabs} suggestions={suggestions} season={season} source={data.source} canLock={authMode() === "enabled"} />;
}

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <Suspense fallback={<div style={{ padding: 32, color: "var(--muted)" }}>Loading…</div>}>
      <ExploreLoader searchParams={searchParams} />
    </Suspense>
  );
}
