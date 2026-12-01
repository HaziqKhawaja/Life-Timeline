import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Profiles from "@/components/Profiles";
import { authMode } from "@/lib/auth";
import { getTimelineData, type TimelineResult } from "@/lib/getTimeline";
import { listPeople } from "@/lib/profiles";
import { SEASONS, seasonOf, type Season } from "@/lib/season";
import { todayISO } from "@/lib/today";
import s from "@/components/timeline.module.css";

export const metadata: Metadata = { title: "Profiles · Life Timeline" };

async function ProfilesLoader({ searchParams }: { searchParams: PageProps<"/profiles">["searchParams"] }) {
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
  // Keep the backdrop the previous page was showing (passed in links); otherwise use today's season.
  const { season: param } = await searchParams;
  const season = SEASONS.includes(param as Season) ? (param as Season) : seasonOf(Number(todayISO().slice(5, 7)));
  return <Profiles people={listPeople(data)} tabs={data.tabs} season={season} source={data.source} canLock={authMode() === "enabled"} />;
}

export default function ProfilesPage({ searchParams }: PageProps<"/profiles">) {
  return (
    <Suspense fallback={<div style={{ padding: 32, color: "var(--muted)" }}>Loading…</div>}>
      <ProfilesLoader searchParams={searchParams} />
    </Suspense>
  );
}
