import { Suspense } from "react";
import { connection } from "next/server";
import Timeline from "@/components/Timeline";
import { getTimelineData, type TimelineResult } from "@/lib/getTimeline";
import { authMode } from "@/lib/auth";
import s from "@/components/timeline.module.css";

/** "Today" is computed in this timezone so the highlight and default year match your calendar, not the server's. */
const TIMEZONE = process.env.TIMEZONE ?? "America/Edmonton";

function todayISO(): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

async function TimelineLoader() {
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

  // Open on this year if it has anything in it, otherwise the latest year with data.
  const years = data.entries.flatMap((e) => [Number(e.start.slice(0, 4)), Number(e.end.slice(0, 4))]);
  const initialYear = years.includes(thisYear) || years.length === 0 ? thisYear : Math.max(...years);

  return <Timeline data={data} initialYear={initialYear} today={today} source={data.source} canLock={authMode() === "enabled"} />;
}

export default function Page() {
  return (
    <main>
      <Suspense fallback={<div style={{ padding: 32, color: "var(--muted)" }}>Loading timeline…</div>}>
        <TimelineLoader />
      </Suspense>
    </main>
  );
}
