import { cacheLife, cacheTag } from "next/cache";
import { fetchDocTabs, googleConfigured } from "./googleDoc";
import { mockTabs } from "./mockData";
import { parseDocTabs } from "./parseDoc";
import type { DocTab, TimelineData } from "./types";

export const TIMELINE_TAG = "timeline";

export type TimelineResult = TimelineData & { source: "google" | "mock" };

/** Google Docs when configured, otherwise mock data. Google errors propagate. */
async function loadTabs(): Promise<{ tabs: DocTab[]; source: TimelineResult["source"] }> {
  if (googleConfigured()) return { tabs: await fetchDocTabs(), source: "google" };
  return { tabs: mockTabs, source: "mock" };
}

/** Parsed timeline, cached ~1 hour. Revalidate TIMELINE_TAG to force a refresh. */
export async function getTimelineData(): Promise<TimelineResult> {
  "use cache";
  cacheLife("hours");
  cacheTag(TIMELINE_TAG);
  const { tabs, source } = await loadTabs();
  return { ...parseDocTabs(tabs), source };
}
