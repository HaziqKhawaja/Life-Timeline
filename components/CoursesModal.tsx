"use client";

import { useEffect, useRef } from "react";
import { MONTH_NAMES } from "@/lib/calendarLayout";
import { TERM_MONTHS } from "@/lib/courses";
import type { Semester } from "@/lib/types";
import { BookIcon } from "./DayIcons";
import s from "./courses.module.css";

interface Props {
  semester: Semester;
  onClose: () => void;
}

/** The courses taken in one semester, and who with. */
export default function CoursesModal({ semester, onClose }: Props) {
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialog.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const [from, to] = TERM_MONTHS[semester.term];
  const title = `${semester.term} ${semester.year}`;
  const n = semester.courses.length;

  return (
    <div className={s.overlay} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.modal} role="dialog" aria-modal="true" aria-label={`Courses, ${title}`} tabIndex={-1} ref={dialog}>
        <div className={s.head}>
          <span className={s.icon}>
            <BookIcon />
          </span>
          <div>
            <h2 className={s.title}>{title}</h2>
            <p className={s.sub}>
              {MONTH_NAMES[from - 1].slice(0, 3)} – {MONTH_NAMES[to - 1].slice(0, 3)} · {n} {n === 1 ? "course" : "courses"}
            </p>
          </div>
          <button className={s.close} onClick={onClose} aria-label="Close courses">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <ul className={s.list}>
          {semester.courses.map((c, i) => (
            <li key={i} className={s.course}>
              <span className={s.name}>{c.name}</span>
              {c.with && <span className={s.with}>with {c.with}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
