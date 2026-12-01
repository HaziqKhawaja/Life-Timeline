"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Season } from "@/lib/season";
import n from "./navMenu.module.css";

/** Every page in the app, in menu order. Add new pages here. */
const PAGES: { href: string; label: string; icon: React.ReactNode }[] = [
  {
    href: "/",
    label: "Timeline",
    icon: (
      <>
        <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
        <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
      </>
    ),
  },
  {
    href: "/explore",
    label: "Exploration",
    icon: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  },
  {
    href: "/profiles",
    label: "Profiles",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14a6.5 6.5 0 0 1 3 6" />
      </>
    ),
  },
];

interface Props {
  /** The season scene on screen now; other pages open with the same backdrop. */
  season: Season;
}

/** Hamburger menu, top-left opposite the search button, linking to every page. */
export default function NavMenu({ season }: Props) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (ev: PointerEvent) => {
      if (!root.current?.contains(ev.target as Node)) setOpen(false);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={n.root} ref={root}>
      <button
        className={n.trigger}
        aria-label="Menu"
        title="Menu"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>
      {open && (
        <nav id={menuId} className={n.menu} aria-label="Pages">
          {PAGES.map((page) => {
            const current = page.href === "/" ? pathname === "/" : pathname.startsWith(page.href);
            // The timeline works out its own season from the months on screen.
            const href = page.href === "/" ? "/" : `${page.href}?season=${season}`;
            return (
              <Link key={page.href} href={href} className={n.item} aria-current={current ? "page" : undefined} onClick={() => setOpen(false)}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {page.icon}
                </svg>
                {page.label}
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}
