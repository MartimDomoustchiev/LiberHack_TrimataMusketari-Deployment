"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import "@/styles/people.css";

/**
 * Wraps a card so it tips toward the pointer (perspective 1000px, at most `max` degrees) with a soft light that follows it.
 * Hover-capable devices only, never under reduced motion, and it holds still while a form inside it is open or has focus.
 */
export function Tilt({ children, max = 6, className = "" }: { children: ReactNode; max?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  const reset = () => {
    cancelAnimationFrame(frame.current);
    const node = ref.current;
    if (!node) return;
    node.dataset.active = "false";
    node.style.removeProperty("--rx");
    node.style.removeProperty("--ry");
  };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const node = ref.current;
    if (!node || e.pointerType !== "mouse") return;
    if (!window.matchMedia("(hover: hover)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const active = document.activeElement;
    const typing = active instanceof HTMLElement && node.contains(active) && active.matches("input, textarea, select");
    if (node.querySelector("details[open]") || typing) return reset();
    const { clientX, clientY } = e;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const r = node.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const py = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
      node.dataset.active = "true";
      node.style.setProperty("--rx", `${((0.5 - py) * 2 * max).toFixed(2)}deg`);
      node.style.setProperty("--ry", `${((px - 0.5) * 2 * max).toFixed(2)}deg`);
      node.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      node.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    });
  };

  return (
    <div ref={ref} className={`people-tilt ${className}`} onPointerMove={onMove} onPointerLeave={reset} onPointerCancel={reset}>
      {children}
    </div>
  );
}
