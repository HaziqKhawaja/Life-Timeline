"use client";

import { useTransition } from "react";
import { logout, refreshTimeline } from "@/app/actions";
import ThemeToggle from "./ThemeToggle";
import s from "./timeline.module.css";

interface Props {
  source: "google" | "mock";
  canLock: boolean;
}

export default function HeaderActions({ source, canLock }: Props) {
  const [refreshing, startRefresh] = useTransition();
  return (
    <div className={s.actions}>
      {source === "mock" && (
        <span className={s.badge} title="Google Doc credentials aren't set, so sample data is shown.">
          Mock data
        </span>
      )}
      <ThemeToggle />
      <button
        className={s.iconBtn}
        onClick={() => startRefresh(() => refreshTimeline())}
        disabled={refreshing}
        aria-label="Refresh from Google Doc"
        title="Refresh from Google Doc"
      >
        <svg className={refreshing ? s.spin : undefined} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      </button>
      {canLock && (
        <form action={logout}>
          <button className={s.iconBtn} aria-label="Lock" title="Lock">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </button>
        </form>
      )}
    </div>
  );
}
