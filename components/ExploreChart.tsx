"use client";

import { PALETTE } from "@/lib/calendarLayout";
import type { GroupBy, QueryGroup, SplitBy } from "@/lib/explore/query";
import type { ChartData, ChartSpec } from "@/lib/explore/types";
import s from "./explore.module.css";

type ColorOf = (tab: string) => string;

const OTHER = "Other";
const W = 640;

const fmt = (n: number) => n.toLocaleString("en-US");
const unit = (d: ChartData, n: number) => (d.metric === "days" ? `${fmt(n)} day${n === 1 ? "" : "s"}` : fmt(n));

/** Colour for a series or category value: tab colours for tabs, muted for "Other", the palette otherwise. */
function colorFor(dim: GroupBy | SplitBy, key: string, index: number, colorOf: ColorOf): string {
  if (key === OTHER) return "var(--muted)";
  if (dim === "tab") return colorOf(key);
  return PALETTE[(index + 1) % PALETTE.length];
}

/** Round axis maximum with ~4 whole-number steps. */
function niceScale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 1, step: 1 };
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = Math.max(1, (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag);
  return { top: Math.ceil(max / step) * step, step };
}

/** Axis labels: "Apr" when every month is in one year, else "Apr '23". */
function shortLabels(d: ChartData): string[] {
  if (d.groupBy !== "month") return d.groups.map((g) => g.label);
  const oneYear = new Set(d.groups.map((g) => g.key.slice(0, 4))).size === 1;
  return d.groups.map((g) => (oneYear ? g.label.slice(0, 3) : `${g.label.slice(0, 3)} '${g.key.slice(2, 4)}`));
}

function tooltip(d: ChartData, g: QueryGroup): string {
  const parts = d.splitKeys.filter((k) => g.split?.[k]).map((k) => `${k}: ${unit(d, g.split![k])}`);
  return `${g.label}: ${unit(d, g.value)}${parts.length ? `\n${parts.join("\n")}` : ""}`;
}

const truncate = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

function Legend({ d, colorOf }: { d: ChartData; colorOf: ColorOf }) {
  if (!d.splitKeys.length) return null;
  return (
    <ul className={s.legend}>
      {d.splitKeys.map((k, i) => (
        <li key={k}>
          <span className={s.swatch} style={{ background: colorFor(d.splitBy, k, i, colorOf) }} />
          {k}
        </li>
      ))}
    </ul>
  );
}

/** Stacked segments for one group, bottom to top (or left to right). */
function segments(d: ChartData, g: QueryGroup, index: number, colorOf: ColorOf): { key: string; value: number; color: string }[] {
  if (d.splitKeys.length && g.split) {
    return d.splitKeys.map((k, i) => ({ key: k, value: g.split![k] ?? 0, color: colorFor(d.splitBy, k, i, colorOf) })).filter((x) => x.value > 0);
  }
  const color = d.groupBy === "tab" || d.groupBy === "category" || d.groupBy === "person" ? colorFor(d.groupBy, g.key, index, colorOf) : "var(--accent)";
  return g.value > 0 ? [{ key: g.key, value: g.value, color }] : [];
}

// ---------- Vertical bars ----------

function BarChart({ d, colorOf }: { d: ChartData; colorOf: ColorOf }) {
  const H = 260;
  const m = { l: 40, r: 8, t: 18, b: 30 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const n = d.groups.length;
  // Stacks can exceed the group total when an entry counts for several people, so scale to the tallest stack.
  const stackMax = Math.max(...d.groups.map((g, i) => segments(d, g, i, colorOf).reduce((t, x) => t + x.value, 0)), 0);
  const { top, step } = niceScale(Math.max(stackMax, ...d.groups.map((g) => g.value)));
  const y = (v: number) => m.t + ph - (v / top) * ph;
  const band = pw / Math.max(n, 1);
  const barW = Math.min(52, band * 0.68);
  const labels = shortLabels(d);
  const every = Math.ceil(n / 12);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img">
      {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
        <g key={v}>
          <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className={v === 0 ? s.axis : s.grid} />
          <text x={m.l - 8} y={y(v)} className={s.tick} textAnchor="end" dominantBaseline="middle">
            {fmt(v)}
          </text>
        </g>
      ))}
      {d.groups.map((g, i) => {
        const x = m.l + band * i + (band - barW) / 2;
        let acc = 0;
        const segs = segments(d, g, i, colorOf);
        const stackTop = segs.reduce((t, sgm) => t + sgm.value, 0);
        return (
          <g key={g.key} className={s.mark}>
            <title>{tooltip(d, g)}</title>
            <rect x={m.l + band * i} y={m.t} width={band} height={ph} fill="transparent" />
            {segs.map((sgm, j) => {
              const y0 = y(acc);
              acc += sgm.value;
              const y1 = y(acc);
              const isTop = j === segs.length - 1;
              return <rect key={sgm.key} x={x} y={y1} width={barW} height={Math.max(0, y0 - y1 - (isTop ? 0 : 1))} rx={isTop ? 4 : 0} fill={sgm.color} />;
            })}
            {n <= 16 && g.value > 0 && (
              <text x={x + barW / 2} y={y(stackTop) - 6} className={s.valueLabel} textAnchor="middle">
                {fmt(g.value)}
              </text>
            )}
            {i % every === 0 && (
              <text x={x + barW / 2} y={H - m.b + 18} className={s.tick} textAnchor="middle">
                {truncate(labels[i], Math.max(4, Math.floor((band * every) / 7)))}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------- Line ----------

function LineChart({ d, colorOf }: { d: ChartData; colorOf: ColorOf }) {
  const H = 240;
  const m = { l: 40, r: 14, t: 16, b: 30 };
  const pw = W - m.l - m.r;
  const ph = H - m.t - m.b;
  const n = d.groups.length;
  const seriesMode = d.splitKeys.length > 0 && d.splitKeys.length <= 6;
  const values = seriesMode ? d.groups.flatMap((g) => d.splitKeys.map((k) => g.split?.[k] ?? 0)) : d.groups.map((g) => g.value);
  const { top, step } = niceScale(Math.max(0, ...values));
  const x = (i: number) => m.l + (n <= 1 ? pw / 2 : (i / (n - 1)) * pw);
  const y = (v: number) => m.t + ph - (v / top) * ph;
  const labels = shortLabels(d);
  const every = Math.ceil(n / 10);
  const path = (vals: number[]) => vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const series = seriesMode
    ? d.splitKeys.map((k, i) => ({ key: k, color: colorFor(d.splitBy, k, i, colorOf), vals: d.groups.map((g) => g.split?.[k] ?? 0) }))
    : [{ key: "total", color: "var(--accent)", vals: d.groups.map((g) => g.value) }];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img">
      {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
        <g key={v}>
          <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} className={v === 0 ? s.axis : s.grid} />
          <text x={m.l - 8} y={y(v)} className={s.tick} textAnchor="end" dominantBaseline="middle">
            {fmt(v)}
          </text>
        </g>
      ))}
      {!seriesMode && <path d={`${path(series[0].vals)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} className={s.area} />}
      {series.map((sr) => (
        <g key={sr.key}>
          <path d={path(sr.vals)} fill="none" stroke={sr.color} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
          {n <= 40 && sr.vals.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={2.75} fill={sr.color} />)}
        </g>
      ))}
      {d.groups.map((g, i) => (
        <g key={g.key} className={s.hoverCol}>
          <title>{tooltip(d, g)}</title>
          <rect x={x(i) - pw / Math.max(n - 1, 1) / 2} y={m.t} width={pw / Math.max(n - 1, 1)} height={ph} fill="transparent" />
          <line x1={x(i)} x2={x(i)} y1={m.t} y2={m.t + ph} className={s.hoverLine} />
          {i % every === 0 && (
            <text x={x(i)} y={H - m.b + 18} className={s.tick} textAnchor="middle">
              {labels[i]}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

// ---------- Horizontal bars ----------

function HBarChart({ d, colorOf }: { d: ChartData; colorOf: ColorOf }) {
  const rowH = 28;
  const labelW = 132;
  const valueW = 64;
  const groups = d.groups.filter((g) => g.value > 0);
  const H = groups.length * rowH + 8;
  const stackMax = Math.max(1, ...groups.map((g, i) => segments(d, g, i, colorOf).reduce((t, x) => t + x.value, 0)));
  const scale = (W - labelW - valueW) / stackMax;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={s.svg} role="img">
      {groups.map((g, i) => {
        const yTop = 4 + i * rowH;
        let acc = 0;
        const segs = segments(d, g, i, colorOf);
        const width = segs.reduce((t, x) => t + x.value, 0) * scale;
        return (
          <g key={g.key} className={s.mark}>
            <title>{tooltip(d, g)}</title>
            <rect x={0} y={yTop} width={W} height={rowH} fill="transparent" />
            <text x={labelW - 10} y={yTop + rowH / 2} className={s.rowLabel} textAnchor="end" dominantBaseline="middle">
              {truncate(g.label, 18)}
            </text>
            {segs.map((sgm, j) => {
              const x0 = labelW + acc * scale;
              acc += sgm.value;
              const isLast = j === segs.length - 1;
              return <rect key={sgm.key} x={x0} y={yTop + 5} width={Math.max(2, sgm.value * scale - (isLast ? 0 : 1))} height={rowH - 10} rx={isLast ? 4 : 0} fill={sgm.color} />;
            })}
            <text x={labelW + width + 8} y={yTop + rowH / 2} className={s.valueLabel} dominantBaseline="middle">
              {unit(d, g.value)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

// ---------- Donut ----------

function DonutChart({ d, colorOf }: { d: ChartData; colorOf: ColorOf }) {
  const MAX_SLICES = 7;
  const nonZero = d.groups.filter((g) => g.value > 0);
  const slices =
    nonZero.length > MAX_SLICES
      ? [...nonZero.slice(0, MAX_SLICES - 1), { key: OTHER, label: OTHER, value: nonZero.slice(MAX_SLICES - 1).reduce((t, g) => t + g.value, 0) }]
      : nonZero;
  const sum = slices.reduce((t, g) => t + g.value, 0);
  const R = 90;
  const r = 58;
  const C = 110;
  let angle = -Math.PI / 2;
  const arc = (a0: number, a1: number) => {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) => `${(C + rad * Math.cos(a)).toFixed(2)},${(C + rad * Math.sin(a)).toFixed(2)}`;
    return `M${p(R, a0)}A${R},${R} 0 ${large} 1 ${p(R, a1)}L${p(r, a1)}A${r},${r} 0 ${large} 0 ${p(r, a0)}Z`;
  };
  // Slices take time-group colours from the palette, category colours from colorFor.
  const colors = slices.map((g, i) => (d.groupBy === "year" || d.groupBy === "month" ? (g.key === OTHER ? "var(--muted)" : PALETTE[(i + 1) % PALETTE.length]) : colorFor(d.groupBy, g.key, i, colorOf)));

  return (
    <div className={s.donutWrap}>
      <svg viewBox="0 0 220 220" className={s.donut} role="img">
        {slices.length === 1 ? (
          <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke={colors[0]} strokeWidth={R - r} />
        ) : (
          slices.map((g, i) => {
            const a0 = angle;
            angle += (g.value / sum) * Math.PI * 2;
            return (
              <path key={g.key} d={arc(a0, angle)} fill={colors[i]} className={s.slice}>
                <title>{`${g.label}: ${unit(d, g.value)} (${Math.round((g.value / sum) * 100)}%)`}</title>
              </path>
            );
          })
        )}
        <text x={C} y={C - 4} className={s.donutTotal} textAnchor="middle">
          {fmt(sum)}
        </text>
        <text x={C} y={C + 18} className={s.tick} textAnchor="middle">
          {d.metric === "days" ? "days" : "total"}
        </text>
      </svg>
      <ul className={s.donutLegend}>
        {slices.map((g, i) => (
          <li key={g.key}>
            <span className={s.swatch} style={{ background: colors[i] }} />
            <span className={s.donutName}>{g.label}</span>
            <span className={s.donutValue}>
              {unit(d, g.value)} <span className={s.muted}>· {Math.round((g.value / sum) * 100)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Stat ----------

function Stat({ d }: { d: ChartData }) {
  return (
    <div className={s.stat}>
      <span className={s.statValue}>{fmt(d.total)}</span>
      <span className={s.statUnit}>{d.metric === "days" ? (d.total === 1 ? "day" : "days") : d.total === 1 ? "entry" : "entries"}</span>
      {d.metric === "days" && <span className={s.muted}>across {fmt(d.matched)} entries</span>}
    </div>
  );
}

function summary(spec: ChartSpec): string {
  const d = spec.data;
  if (spec.kind === "stat") return `${spec.title}: ${unit(d, d.total)}`;
  return `${spec.title}. ${d.groups.map((g) => `${g.label}: ${unit(d, g.value)}`).join(", ")}.`;
}

export default function ExploreChart({ spec, colorOf }: { spec: ChartSpec; colorOf: ColorOf }) {
  const d = spec.data;
  const empty = d.matched === 0;
  // Bars and lines need a dimension; fall back to a ranking for categories and a stat for a single total.
  const kind = spec.kind !== "stat" && d.groupBy === "none" ? "stat" : spec.kind;
  return (
    <figure className={s.chart} data-kind={kind} aria-label={summary(spec)}>
      <figcaption className={s.chartHead}>
        <span className={s.chartTitle}>{spec.title}</span>
        {spec.subtitle && <span className={s.chartSub}>{spec.subtitle}</span>}
      </figcaption>
      {empty ? (
        <p className={s.emptyChart}>Nothing matched.</p>
      ) : (
        <>
          {kind === "bar" && <BarChart d={d} colorOf={colorOf} />}
          {kind === "line" && <LineChart d={d} colorOf={colorOf} />}
          {kind === "hbar" && <HBarChart d={d} colorOf={colorOf} />}
          {kind === "donut" && <DonutChart d={d} colorOf={colorOf} />}
          {kind === "stat" && <Stat d={d} />}
          {kind !== "donut" && kind !== "stat" && <Legend d={d} colorOf={colorOf} />}
        </>
      )}
    </figure>
  );
}
