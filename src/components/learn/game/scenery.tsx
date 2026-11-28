import type { Scenery as Kind } from "@/lib/learn/game";

/**
 * The background of one region of the world map: soft clouds, far hills, a near ridge and a few details that set the
 * mood (a skyline, a pine forest, mountains, a coast). Colours come from the region's CSS variables, so light and dark
 * themes both work. Purely decorative.
 */
export function Scenery({ kind, height }: { kind: Kind; height: number }) {
  // side details every ~360px down the region, alternating left and right
  const marks = Array.from({ length: Math.max(1, Math.floor((height - 260) / 360)) }, (_, i) => ({ y: 220 + i * 360, left: i % 2 === 0 }));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="g-anim-drift absolute left-[6%] top-10 w-28 opacity-80" viewBox="0 0 120 40"><ellipse cx="40" cy="26" rx="34" ry="12" fill="var(--road)" /><ellipse cx="72" cy="20" rx="30" ry="14" fill="var(--road)" /></svg>
      <svg className="g-anim-drift absolute right-[8%] top-28 w-20 opacity-70 [animation-delay:-7s]" viewBox="0 0 120 40"><ellipse cx="50" cy="24" rx="40" ry="12" fill="var(--road)" /><ellipse cx="80" cy="18" rx="24" ry="12" fill="var(--road)" /></svg>

      {marks.map(({ y, left }, i) => (
        <svg key={i} className={`absolute w-24 sm:w-32 ${left ? "left-0 sm:left-[4%]" : "right-0 sm:right-[4%]"}`} style={{ top: y }} viewBox="0 0 120 100">
          <Detail kind={kind} flip={!left} />
        </svg>
      ))}

      <svg className="absolute inset-x-0 bottom-0 h-40 w-full" viewBox="0 0 400 160" preserveAspectRatio="none">
        <path d="M0 90 Q60 50 120 78 T240 70 T400 64 V160 H0 Z" fill="var(--far)" />
        <path d="M0 122 Q80 92 170 118 T330 108 T400 112 V160 H0 Z" fill="var(--hill)" />
      </svg>
    </div>
  );
}

function Detail({ kind, flip }: { kind: Kind; flip: boolean }) {
  const t = flip ? "translate(120 0) scale(-1 1)" : undefined;
  switch (kind) {
    case "city":
      return (
        <g transform={t} fill="var(--deco)" opacity="0.55">
          <rect x="8" y="38" width="22" height="62" rx="3" />
          <rect x="34" y="20" width="26" height="80" rx="3" />
          <rect x="64" y="50" width="20" height="50" rx="3" />
          <rect x="88" y="32" width="22" height="68" rx="3" />
          {[28, 42, 56, 70].map((y) => <rect key={y} x="40" y={y} width="5" height="6" rx="1" fill="var(--road)" />)}
          {[28, 42, 56, 70].map((y) => <rect key={`b${y}`} x="50" y={y} width="5" height="6" rx="1" fill="var(--road)" />)}
        </g>
      );
    case "forest":
      return (
        <g transform={t} fill="var(--deco)" opacity="0.6">
          <path d="M22 100 L22 82 L8 82 L22 58 L12 58 L26 30 L40 58 L30 58 L44 82 L30 82 L30 100 Z" />
          <path d="M66 100 L66 78 L50 78 L66 48 L56 48 L72 14 L88 48 L78 48 L94 78 L78 78 L78 100 Z" />
          <circle cx="104" cy="86" r="12" />
        </g>
      );
    case "mountains":
      return (
        <g transform={t} opacity="0.6">
          <path d="M0 100 L38 30 L76 100 Z" fill="var(--deco)" />
          <path d="M38 30 L48 48 L40 44 L33 50 L28 47 Z" fill="var(--road)" />
          <path d="M46 100 L84 44 L120 100 Z" fill="var(--deco)" />
        </g>
      );
    case "coast":
      return (
        <g transform={t} opacity="0.65">
          <circle cx="92" cy="26" r="14" fill="var(--sun)" opacity="0.7" />
          <path d="M4 64 Q18 56 32 64 T60 64 T88 64 T116 64" fill="none" stroke="var(--deco)" strokeWidth="5" strokeLinecap="round" />
          <path d="M14 82 Q28 74 42 82 T70 82 T98 82" fill="none" stroke="var(--deco)" strokeWidth="5" strokeLinecap="round" />
          <path d="M40 54 L40 20 L58 50 Z" fill="var(--deco)" />
        </g>
      );
  }
}
