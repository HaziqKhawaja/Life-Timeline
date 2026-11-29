import { MONTH_NAMES, WEEKDAYS, type MonthLayout } from "@/lib/calendarLayout";
import { fitnessByDay, HIGH_STEPS } from "@/lib/fitness";
import type { Entry, ISODate } from "@/lib/types";
import { DayBadges } from "./FitnessIcons";
import s from "./timeline.module.css";

interface Props {
  layout: MonthLayout;
  today: ISODate;
  colorOf: (tab: string) => string;
  onOpen: () => void;
}

const MAX_LANES = 4;
const MAX_DOTS = 4;

/** One distinct dot per tab for the day, so a busy day doesn't overflow the cell. */
function dotTabs(entries: Entry[] | undefined): string[] {
  if (!entries) return [];
  return [...new Set(entries.map((e) => e.tab))].slice(0, MAX_DOTS);
}

export default function MonthMini({ layout, today, colorOf, onOpen }: Props) {
  const lanes = Math.min(layout.laneCount, MAX_LANES);
  const fitness = fitnessByDay(layout.singles);
  return (
    <button
      className={s.month}
      onClick={onOpen}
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
                data-high-steps={(day && (fitness.get(day)?.steps ?? 0) > HIGH_STEPS) || undefined}
              >
                {day && (
                  <>
                    <DayBadges fitness={fitness.get(day)} />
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
  );
}
