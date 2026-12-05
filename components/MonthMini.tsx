import { memo } from "react";
import { isSubtleBar, MONTH_NAMES, WEEKDAYS, type MonthLayout } from "@/lib/calendarLayout";
import { dayMarkers, isCrowd } from "@/lib/dayMarkers";
import type { Entry, ISODate, Semester } from "@/lib/types";
import { BookIcon, DayBadges, SuitcaseIcon } from "./DayIcons";
import s from "./timeline.module.css";

interface Props {
  layout: MonthLayout;
  today: ISODate;
  colorOf: (tab: string) => string;
  onOpen: (month: number) => void;
  /** This month's semester courses, when it has any. */
  semester?: Semester;
  onOpenCourses?: (semester: Semester) => void;
}

const MAX_LANES = 4;

/** Internship ran May 2024 – Aug 2025 (inclusive), as year*12+month indices. */
const INTERNSHIP_START = 2024 * 12 + 5;
const INTERNSHIP_END = 2025 * 12 + 8;

function isInternshipMonth(year: number, month: number): boolean {
  const i = year * 12 + month;
  return i >= INTERNSHIP_START && i <= INTERNSHIP_END;
}
const MAX_DOTS = 4;

/** One distinct dot per tab for the day, so a busy day doesn't overflow the cell. */
function dotTabs(entries: Entry[] | undefined): string[] {
  if (!entries) return [];
  return [...new Set(entries.map((e) => e.tab))].slice(0, MAX_DOTS);
}

const MonthMini = memo(function MonthMini({ layout, today, colorOf, onOpen, semester, onOpenCourses }: Props) {
  const lanes = Math.min(layout.laneCount, MAX_LANES);
  const markers = dayMarkers(layout);
  const internship = isInternshipMonth(layout.year, layout.month);
  const showCourses = Boolean(semester && onOpenCourses);
  return (
    <div className={s.monthWrap}>
      <button
        className={s.month}
        onClick={() => onOpen(layout.month)}
        aria-label={`Open ${MONTH_NAMES[layout.month - 1]} ${layout.year}, ${layout.entryCount} entries`}
        style={{ "--lanes": lanes } as React.CSSProperties}
      >
        <div className={s.monthHead}>
          <span className={s.monthName}>{MONTH_NAMES[layout.month - 1]}</span>
          {layout.entryCount > 0 && <span className={s.monthCount}>{layout.entryCount}</span>}
        </div>
        <div className={s.weekdays}>
          {WEEKDAYS.map((d, i) => (
            <span key={i}>{d}</span>
          ))}
        </div>
        <div className={s.miniWeeks}>
          {layout.weeks.map((w, wi) => (
            <div key={wi} className={s.miniWeek}>
              {w.days.map((day, di) => (
                <div
                  key={di}
                  className={s.miniDay}
                  data-empty={!day || undefined}
                  data-today={day === today || undefined}
                  data-high-steps={(day && markers.get(day)?.highSteps) || undefined}
                  data-crowd={(day && isCrowd(markers.get(day)?.people)) || undefined}
                >
                  {day && (
                    <>
                      <DayBadges markers={markers.get(day)} single />
                      <span className={s.miniNum}>{Number(day.slice(8))}</span>
                      <span className={s.dots}>
                        {dotTabs(layout.singles.get(day)).map((tab) => (
                          <i key={tab} style={{ background: colorOf(tab) }} />
                        ))}
                      </span>
                    </>
                  )}
                </div>
              ))}
              {w.segments
                .filter((sg) => sg.lane < MAX_LANES)
                .map((sg) => (
                  <span
                    key={sg.entry.id}
                    className={s.miniBar}
                    data-cl={sg.continuesLeft || undefined}
                    data-cr={sg.continuesRight || undefined}
                    data-approx={sg.entry.approximate || undefined}
                    data-subtle={isSubtleBar(sg.entry) || undefined}
                    style={
                      {
                        "--c": colorOf(sg.entry.tab),
                        "--lane": sg.lane,
                        left: `calc(${(sg.colStart / 7) * 100}% + 2px)`,
                        width: `calc(${((sg.colEnd - sg.colStart + 1) / 7) * 100}% - 4px)`,
                      } as React.CSSProperties
                    }
                  />
                ))}
            </div>
          ))}
        </div>
      </button>
      {(internship || showCourses) && (
        <div className={s.cornerIcons}>
          {internship && (
            <span className={s.cornerIcon} data-tip="Gigadat Internship" role="img" aria-label="Gigadat Internship" tabIndex={0}>
              <SuitcaseIcon />
            </span>
          )}
          {semester && onOpenCourses && (
            <button className={s.cornerIcon} data-tip="Courses this semester" aria-label="Courses this semester" onClick={() => onOpenCourses(semester)}>
              <BookIcon />
            </button>
          )}
        </div>
      )}
    </div>
  );
});

export default MonthMini;
