"use client";

import { useRef, type ReactNode } from "react";

/**
 * A block that tilts toward the mouse pointer (perspective, small angle) with a soft glare that follows it.
 * Only for hover-capable devices with a fine pointer, and never under reduced motion. It eases back when the pointer
 * leaves, and the tilt follows the pointer 1 to 1 while it is over the block. Pass the rounding in `className` so the glare
 * clips to the same corners.
 */
export function Tilt({ children, className = "", max = 7, glare = true }: {
  children: ReactNode;
  className?: string;
  max?: number;
  glare?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function allowed() {
    return window.matchMedia("(hover: hover) and (pointer: fine)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function move(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el || e.pointerType !== "mouse" || !allowed()) return;
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
      el.dataset.active = "true";
      el.style.setProperty("--ry", `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${(-(py - 0.5) * 2 * max).toFixed(2)}deg`);
      el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
      el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
    });
  }

  function leave() {
    cancelAnimationFrame(frame.current);
    const el = ref.current;
    if (!el) return;
    delete el.dataset.active;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  }

  return (
    <div ref={ref} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave} className={`mk-tilt ${className}`}>
      {children}
      {glare && <span aria-hidden="true" className="mk-glare" />}
    </div>
  );
}
