import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Profile from "@/components/Profile";
import { authMode } from "@/lib/auth";
import { getTimelineData, type TimelineResult } from "@/lib/getTimeline";
import { profileData } from "@/lib/profiles";
import { SEASONS, seasonOf, type Season } from "@/lib/season";
import { todayISO } from "@/lib/today";
import s from "@/components/timeline.module.css";

export async function generateMetadata({ params }: PageProps<"/profiles/[person]">): Promise<Metadata> {
  const { person } = await params;
  try {
    const profile = profileData(await getTimelineData(), person);
    return { title: `${profile?.name ?? "Profile"} · Life Timeline` };
  } catch {
    return { title: "Profile · Life Timeline" };
  }
}

async function ProfileLoader({ params, searchParams }: PageProps<"/profiles/[person]">) {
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
  const { person } = await params;
  const profile = profileData(data, person);
  if (!profile) notFound();
  const { season: seasonParam, year: yearParam } = await searchParams;
  const season = SEASONS.includes(seasonParam as Season) ? (seasonParam as Season) : seasonOf(Number(todayISO().slice(5, 7)));
  const year = profile.years.includes(Number(yearParam)) ? Number(yearParam) : null;
  return <Profile profile={profile} initialYear={year} season={season} source={data.source} canLock={authMode() === "enabled"} />;
}

export default function ProfilePage(props: PageProps<"/profiles/[person]">) {
  return (
    <Suspense fallback={<div style={{ padding: 32, color: "var(--muted)" }}>Loading…</div>}>
      <ProfileLoader {...props} />
    </Suspense>
  );
}
