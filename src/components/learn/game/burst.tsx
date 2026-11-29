import type { CSSProperties } from "react";

const COLORS = ["var(--sun)", "var(--brand)", "var(--flame)", "var(--success)"];

/**
 * A small burst of sparks that flies out of the middle of its (relatively positioned) parent: the secondary action that
 * backs up a success (a right answer, a star that lands). CSS only, decorative, and gone under reduced motion.
 */
export function Burst({ count = 8, distance = 34, delay = 0 }: { count?: number; distance?: number; delay?: number }) {
  return (
    <span aria-hidden="true" className="g-burst">
      {Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + 0.3;
        const reach = distance * (i % 2 === 0 ? 1 : 0.65);
        return (
          <i
            key={i}
            style={{
              "--dx": `${Math.round(Math.cos(angle) * reach)}px`,
              "--dy": `${Math.round(Math.sin(angle) * reach)}px`,
              "--c": COLORS[i % COLORS.length],
              "--d": `${delay + (i % 3) * 25}ms`,
            } as CSSProperties}
          />
        );
      })}
    </span>
  );
}
