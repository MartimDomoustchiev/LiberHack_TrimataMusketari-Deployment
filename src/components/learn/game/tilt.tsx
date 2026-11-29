"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";

/**
 * A card that tilts a few degrees toward the pointer (solid drawing in 3D: perspective 900px, at most 5deg), only on
 * devices that can hover and never for people who prefer less motion. It settles back with a CSS transition, so it can
 * be interrupted at any time. `children` stay flat text; only the card's plane turns.
 */
export function Tilt({ children, className = "", style, max = 5 }: { children: ReactNode; className?: string; style?: CSSProperties; max?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  function allowed() {
    return window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches;
  }
  function move(event: React.PointerEvent<HTMLDivElement>) {
    const node = el.current;
    if (!node || event.pointerType !== "mouse" || !allowed()) return;
    const { clientX, clientY } = event;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const box = node.getBoundingClientRect();
      const x = (clientX - box.left) / box.width - 0.5;
      const y = (clientY - box.top) / box.height - 0.5;
      node.dataset.live = "true";
      node.style.setProperty("--ry", `${(x * 2 * max).toFixed(2)}deg`);
      node.style.setProperty("--rx", `${(-y * 2 * max).toFixed(2)}deg`);
    });
  }
  function leave() {
    const node = el.current;
    cancelAnimationFrame(frame.current);
    if (!node) return;
    node.dataset.live = "false";
    node.style.setProperty("--ry", "0deg");
    node.style.setProperty("--rx", "0deg");
  }

  return (
    <div ref={el} className={`g-tilt ${className}`} style={style} onPointerMove={move} onPointerLeave={leave} onPointerCancel={leave}>
      {children}
    </div>
  );
}
