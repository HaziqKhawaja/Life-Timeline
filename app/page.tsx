import { Suspense } from "react";
import { connection } from "next/server";
import Timeline from "@/components/Timeline";
import { getTimelineData, type TimelineResult } from "@/lib/getTimeline";
import { authMode } from "@/lib/auth";
import { todayISO } from "@/lib/today";
import s from "@/components/timeline.module.css";


async function TimelineLoader({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  let data: TimelineResult;
  try {
    data = await getTimelineData();
  } catch (err) {
    // Shown in full (production would otherwise redact it); the page is behind the password gate.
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
  const thisYear = Number(today.slice(0, 4));

  // ?entry=<id> (links from Exploration) opens that entry's month.
  const { entry: entryId } = await searchParams;
  const initialEntry = typeof entryId === "string" ? data.entries.find((e) => e.id === entryId) : undefined;

  // Otherwise open on this year if it has anything in it, else the latest year with data.
  const years = data.entries.flatMap((e) => [Number(e.start.slice(0, 4)), Number(e.end.slice(0, 4))]);
  const initialYear = initialEntry
    ? Number(initialEntry.start.slice(0, 4))
    : years.includes(thisYear) || years.length === 0
      ? thisYear
      : Math.max(...years);

  return (
    <Timeline data={data} initialYear={initialYear} initialEntry={initialEntry} today={today} source={data.source} canLock={authMode() === "enabled"} />
  );
}

export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <main>
      <Suspense fallback={<div style={{ padding: 32, color: "var(--muted)" }}>Loading timeline…</div>}>
        <TimelineLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
