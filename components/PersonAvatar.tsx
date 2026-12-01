import { PALETTE } from "@/lib/calendarLayout";
import s from "./profiles.module.css";

/** "Sarim Khan" → "SK", "Umesh" → "U", "The bois" → "TB". */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /\p{L}|\p{N}/u.test(w));
  return words
    .slice(0, 2)
    .map((w) => [...w.replace(/^[^\p{L}\p{N}]+/u, "")][0] ?? "")
    .join("")
    .toUpperCase();
}

/** Same colour for the same name, everywhere. */
function colorFor(name: string): string {
  let h = 0;
  for (const ch of name.toLowerCase()) h = (Math.imul(h, 31) + ch.codePointAt(0)!) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

export default function PersonAvatar({ name, size = 56 }: { name: string; size?: number }) {
  return (
    <span className={s.avatar} style={{ "--c": colorFor(name), width: size, height: size, fontSize: size * 0.38 } as React.CSSProperties} aria-hidden>
      {initials(name) || "?"}
    </span>
  );
}
