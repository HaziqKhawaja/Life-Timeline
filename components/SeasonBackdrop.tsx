import { memo } from "react";
import { SEASONS, type Season } from "@/lib/season";
import css from "./seasons.module.css";

/* ---------- Deterministic randomness (same on server and client, so no hydration mismatch) ---------- */

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Kind = "snow" | "petal" | "mote" | "leaf";
interface ParticleSpec {
  kind: Kind;
  count: number;
  size: [number, number];
  dur: [number, number];
  colors: string[];
}

const PARTICLES: Record<Season, ParticleSpec> = {
  winter: { kind: "snow", count: 70, size: [2, 6], dur: [9, 18], colors: ["#ffffff"] },
  spring: { kind: "petal", count: 26, size: [8, 13], dur: [11, 20], colors: ["#f7b8cb", "#f9cfdc", "#ef9fb8", "#fde4ec"] },
  summer: { kind: "mote", count: 22, size: [3, 6], dur: [12, 22], colors: ["#fff6c8", "#ffe98a"] },
  autumn: { kind: "leaf", count: 24, size: [10, 16], dur: [10, 18], colors: ["#e8833a", "#c8452f", "#f0b43c", "#b5562a", "#d9682b"] },
};

function makeParticles(season: Season, seed: number) {
  const spec = PARTICLES[season];
  const r = rng(seed);
  const between = ([lo, hi]: [number, number]) => lo + r() * (hi - lo);
  return Array.from({ length: spec.count }, () => {
    const dur = between(spec.dur);
    return {
      "--x": `${(r() * 100).toFixed(2)}%`,
      "--t": `${dur.toFixed(2)}s`,
      "--d": `${(-r() * dur).toFixed(2)}s`,
      "--s": `${between(spec.size).toFixed(1)}px`,
      "--dx": `${((r() - 0.5) * 240).toFixed(0)}px`,
      "--r": `${((r() - 0.5) * 720).toFixed(0)}deg`,
      "--c": spec.colors[Math.floor(r() * spec.colors.length)],
    } as React.CSSProperties;
  });
}

const PARTICLE_STYLES = Object.fromEntries(SEASONS.map((s, i) => [s, makeParticles(s, 1000 + i * 97)])) as Record<Season, React.CSSProperties[]>;

/* ---------- Scene pieces ---------- */

function Pine({ x, y, h }: { x: number; y: number; h: number }) {
  const tiers = [0, 1, 2].map((i) => {
    const apex = y - h + i * h * 0.24;
    const base = apex + h * 0.42;
    const hw = h * 0.28 * (0.55 + i * 0.25);
    return { apex, base, hw };
  });
  return (
    <g>
      <rect x={x - h * 0.035} y={y - h * 0.12} width={h * 0.07} height={h * 0.14} fill="#5a4a42" />
      {tiers.map(({ apex, base, hw }, i) => (
        <g key={i}>
          <polygon points={`${x},${apex} ${x - hw},${base} ${x + hw},${base}`} fill="#3f5e66" />
          <polygon points={`${x},${apex} ${x - hw * 0.4},${apex + (base - apex) * 0.4} ${x + hw * 0.4},${apex + (base - apex) * 0.4}`} fill="#f8fbfd" />
        </g>
      ))}
    </g>
  );
}

/** Trunk plus a canopy of overlapping circles: [dx, dy, r, colorIndex] scaled by `s`. */
function Tree({ x, y, s, canopy, colors, trunk = "#6b4a3a" }: { x: number; y: number; s: number; canopy: [number, number, number, number][]; colors: string[]; trunk?: string }) {
  return (
    <g>
      <path d={`M${x},${y} L${x},${y - 100 * s}`} stroke={trunk} strokeWidth={14 * s} strokeLinecap="round" />
      <path d={`M${x},${y - 70 * s} L${x - 45 * s},${y - 125 * s} M${x},${y - 80 * s} L${x + 45 * s},${y - 130 * s}`} stroke={trunk} strokeWidth={7 * s} strokeLinecap="round" />
      {canopy.map(([dx, dy, r, c], i) => (
        <circle key={i} cx={x + dx * s} cy={y + dy * s} r={r * s} fill={colors[c % colors.length]} />
      ))}
    </g>
  );
}

const BLOSSOM: [number, number, number, number][] = [
  [-75, -140, 42, 0],
  [-25, -175, 52, 1],
  [40, -160, 48, 2],
  [85, -128, 38, 0],
  [-45, -110, 38, 2],
  [20, -118, 44, 1],
  [-100, -112, 28, 1],
];
const ROUND: [number, number, number, number][] = [
  [0, -150, 58, 0],
  [-45, -112, 42, 1],
  [45, -110, 44, 2],
  [5, -105, 40, 1],
];

function Cloud({ x, y, s, className }: { x: number; y: number; s: number; className?: string }) {
  return (
    <g className={className}>
      <g transform={`translate(${x} ${y}) scale(${s})`} fill="#ffffff">
        <ellipse cx="0" cy="0" rx="90" ry="34" />
        <ellipse cx="-40" cy="-20" rx="45" ry="36" />
        <ellipse cx="25" cy="-32" rx="55" ry="44" />
      </g>
    </g>
  );
}

function Sky({ id, top, bottom }: { id: string; top: string; bottom: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor={bottom} />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill={`url(#${id})`} />
    </>
  );
}

const SCENES: Record<Season, React.ReactNode> = {
  winter: (
    <>
      <Sky id="sky-winter" top="#c6daec" bottom="#eef4f8" />
      <circle cx="1230" cy="250" r="110" fill="#fffaf0" opacity="0.35" />
      <circle cx="1230" cy="250" r="62" fill="#fffaf0" opacity="0.9" />
      <path d="M0 610 L170 470 L310 560 L470 410 L640 555 L800 440 L980 575 L1150 430 L1330 555 L1480 465 L1600 530 V900 H0Z" fill="#b7cbdf" />
      <path d="M470 410 L420 452 L450 445 L470 462 L495 446 L522 455Z M1150 430 L1100 472 L1128 465 L1150 480 L1172 466 L1200 474Z M800 440 L760 474 L785 468 L800 480 L820 470 L842 476Z" fill="#f4f8fb" />
      <path d="M0 700 C300 625 600 690 900 650 S1400 615 1600 665 V900 H0Z" fill="#e1ebf4" />
      {[
        [120, 690, 120],
        [210, 680, 90],
        [1260, 650, 130],
        [1360, 655, 100],
        [1450, 668, 85],
      ].map(([x, y, h], i) => (
        <Pine key={i} x={x} y={y} h={h} />
      ))}
      <path d="M0 790 C400 730 800 800 1200 758 S1500 740 1600 760 V900 H0Z" fill="#f7fafc" />
      {/* Foreground, below the month cards */}
      <Pine x={360} y={905} h={190} />
      <Pine x={1300} y={905} h={150} />
      <Pine x={1430} y={910} h={230} />
      <Pine x={1540} y={905} h={170} />
    </>
  ),
  spring: (
    <>
      <Sky id="sky-spring" top="#bfe2f5" bottom="#fcefef" />
      <circle cx="1260" cy="220" r="58" fill="#fff3c4" />
      <Cloud x={300} y={200} s={0.9} className={css.cloud} />
      <Cloud x={900} y={140} s={0.6} className={`${css.cloud} ${css.cloudSlow}`} />
      <path d="M0 640 C250 560 500 620 750 590 S1250 540 1600 610 V900 H0Z" fill="#b8dcb1" />
      <path d="M0 720 C350 650 700 730 1050 690 S1450 660 1600 700 V900 H0Z" fill="#93c88a" />
      <Tree x={250} y={712} s={1.15} canopy={BLOSSOM} colors={["#f4b6c8", "#f8cad7", "#ee9fb7"]} />
      <Tree x={1370} y={690} s={0.85} canopy={BLOSSOM} colors={["#f8cad7", "#f4b6c8", "#fbe0e8"]} />
      <path d="M0 805 C400 765 900 825 1600 785 V900 H0Z" fill="#7dbb74" />
      {/* Foreground, below the month cards */}
      <Tree x={360} y={905} s={0.7} canopy={BLOSSOM} colors={["#ee9fb7", "#f8cad7", "#f4b6c8"]} />
      <Tree x={1440} y={910} s={0.95} canopy={BLOSSOM} colors={["#f4b6c8", "#ee9fb7", "#f8cad7"]} />
      {Array.from({ length: 26 }, (_, i) => (
        <circle key={i} cx={40 + i * 61} cy={830 + ((i * 37) % 50)} r={4} fill={["#fff5f8", "#ffe27a", "#f7b8cb"][i % 3]} />
      ))}
    </>
  ),
  summer: (
    <>
      <Sky id="sky-summer" top="#6dbdec" bottom="#d8f0fb" />
      <g className={css.rays}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i * Math.PI) / 6;
          // Rounded: server and browser Math.sin can differ in the last digit, which breaks hydration.
          const at = (r: number, f: (n: number) => number, o: number) => Math.round(o + f(a) * r);
          return <line key={i} x1={at(100, Math.cos, 1240)} y1={at(100, Math.sin, 210)} x2={at(135, Math.cos, 1240)} y2={at(135, Math.sin, 210)} stroke="#ffe27a" strokeWidth="10" strokeLinecap="round" />;
        })}
      </g>
      <circle cx="1240" cy="210" r="80" fill="#ffd34d" />
      <Cloud x={250} y={180} s={1} className={css.cloud} />
      <Cloud x={750} y={110} s={0.7} className={`${css.cloud} ${css.cloudSlow}`} />
      <Cloud x={1500} y={330} s={0.55} className={css.cloud} />
      <path d="M0 650 C300 590 600 640 900 610 S1350 570 1600 620 V900 H0Z" fill="#9fd47f" />
      <path d="M0 730 C350 670 750 745 1100 700 S1480 680 1600 710 V900 H0Z" fill="#74bf5c" />
      <Tree x={200} y={725} s={1.1} canopy={ROUND} colors={["#3f8f3e", "#4ea24a", "#388338"]} trunk="#5d4433" />
      <Tree x={1300} y={700} s={0.9} canopy={ROUND} colors={["#4ea24a", "#3f8f3e", "#5bb055"]} trunk="#5d4433" />
      <Tree x={1430} y={712} s={0.7} canopy={ROUND} colors={["#3f8f3e", "#388338", "#4ea24a"]} trunk="#5d4433" />
      <path d="M0 810 C450 770 950 830 1600 790 V900 H0Z" fill="#5ea94c" />
      {/* Foreground, below the month cards */}
      <Tree x={360} y={905} s={0.8} canopy={ROUND} colors={["#388338", "#4ea24a", "#3f8f3e"]} trunk="#5d4433" />
      <Tree x={1300} y={905} s={0.65} canopy={ROUND} colors={["#4ea24a", "#5bb055", "#3f8f3e"]} trunk="#5d4433" />
      <Tree x={1460} y={910} s={0.95} canopy={ROUND} colors={["#3f8f3e", "#388338", "#4ea24a"]} trunk="#5d4433" />
    </>
  ),
  autumn: (
    <>
      <Sky id="sky-autumn" top="#efb486" bottom="#fbe5c4" />
      <circle cx="1180" cy="330" r="120" fill="#ffd994" opacity="0.4" />
      <circle cx="1180" cy="330" r="70" fill="#ffcf7a" />
      <Cloud x={420} y={190} s={0.75} className={`${css.cloud} ${css.cloudSlow}`} />
      <path d="M0 640 C280 570 560 630 840 600 S1300 560 1600 625 V900 H0Z" fill="#dca06a" />
      <path d="M0 725 C350 660 720 740 1080 695 S1470 670 1600 705 V900 H0Z" fill="#c9773f" />
      <Tree x={230} y={718} s={1.15} canopy={ROUND} colors={["#e8833a", "#c8452f", "#f0b43c"]} trunk="#5b3b2a" />
      <Tree x={420} y={705} s={0.75} canopy={ROUND} colors={["#f0b43c", "#e8833a", "#d9682b"]} trunk="#5b3b2a" />
      <Tree x={1340} y={695} s={0.95} canopy={ROUND} colors={["#c8452f", "#d9682b", "#e8833a"]} trunk="#5b3b2a" />
      <path d="M0 810 C420 770 940 830 1600 790 V900 H0Z" fill="#a4552e" />
      {/* Foreground, below the month cards */}
      <Tree x={360} y={905} s={0.8} canopy={ROUND} colors={["#f0b43c", "#c8452f", "#e8833a"]} trunk="#5b3b2a" />
      <Tree x={1300} y={905} s={0.65} canopy={ROUND} colors={["#d9682b", "#f0b43c", "#c8452f"]} trunk="#5b3b2a" />
      <Tree x={1460} y={910} s={0.95} canopy={ROUND} colors={["#e8833a", "#c8452f", "#f0b43c"]} trunk="#5b3b2a" />
      {Array.from({ length: 22 }, (_, i) => (
        <ellipse key={i} cx={50 + i * 72} cy={835 + ((i * 41) % 45)} rx={9} ry={4} transform={`rotate(${(i * 53) % 180} ${50 + i * 72} ${835 + ((i * 41) % 45)})`} fill={["#e8833a", "#f0b43c", "#c8452f"][i % 3]} />
      ))}
    </>
  ),
};

/** Full-screen seasonal scene behind the app. All four are mounted; the active one fades in. */
function SeasonBackdrop({ season }: { season: Season }) {
  return (
    <div className={css.backdrop} aria-hidden>
      {SEASONS.map((s) => (
        <div key={s} className={css.scene} data-active={s === season || undefined}>
          <svg className={css.art} viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
            {SCENES[s]}
          </svg>
        </div>
      ))}
      <div className={css.night} />
      {SEASONS.map((s) => (
        <div key={s} className={css.particles} data-active={s === season || undefined}>
          {PARTICLE_STYLES[s].map((style, i) => (
            <span key={i} className={`${css.p} ${css[PARTICLES[s].kind]}`} style={style}>
              <i />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export default memo(SeasonBackdrop);
