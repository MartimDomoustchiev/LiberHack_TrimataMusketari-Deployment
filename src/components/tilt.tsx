"use client";

import { useRef, type ReactNode } from "react";
import "@/styles/jobs.css";

/**
 * Tilts what is inside toward the pointer (up to 7 degrees, perspective 900px) with a soft light that follows it.
 * Only for a mouse on a device that can hover, and never under reduced motion. It rests flat again when the pointer leaves.
 */
export function Tilt({ children, className = "", max = 7 }: { children: ReactNode; className?: string; max?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);

  function allowed(event: React.PointerEvent) {
    return event.pointerType === "mouse" && window.matchMedia("(hover: hover)").matches && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function move(event: React.PointerEvent<HTMLDivElement>) {
    const box = outer.current;
    const el = inner.current;
    if (!box || !el || !allowed(event)) return;
    const r = box.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (event.clientX - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (event.clientY - r.top) / r.height));
    box.dataset.active = "true";
    el.style.setProperty("--ry", `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-(py - 0.5) * 2 * max).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
  }
  function leave() {
    const box = outer.current;
    const el = inner.current;
    if (!box || !el) return;
    delete box.dataset.active;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  }
  return (
    <div ref={outer} className={`jb-tilt ${className}`} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave}>
      <div ref={inner} className="jb-tilt-in">{children}</div>
    </div>
  );
}
