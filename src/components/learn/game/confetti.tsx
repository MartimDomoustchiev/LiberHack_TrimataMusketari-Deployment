"use client";

import { useEffect, useRef } from "react";

/** A one-off burst of confetti in the brand colours. Decorative; nothing at all for people who prefer less motion. */
export function Confetti({ pieces = 150 }: { pieces?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const g = el.getContext("2d");
    if (!g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      el.width = window.innerWidth * dpr;
      el.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener("resize", resize);

    const colors = ["#ec7000", "#ff9a3d", "#f5b82e", "#2fa39a", "#7c6cf0", "#ff7a6b"];
    const W = () => el.width;
    const H = () => el.height;
    const parts = Array.from({ length: pieces }, (_, i) => {
      const fromLeft = i % 2 === 0;
      const angle = (fromLeft ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9;
      const speed = (9 + Math.random() * 9) * dpr;
      return {
        x: fromLeft ? W() * 0.08 : W() * 0.92,
        y: H() * 0.62,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: (5 + Math.random() * 6) * dpr,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.3,
        color: colors[i % colors.length],
        round: Math.random() < 0.3,
      };
    });

    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = now - start;
      g.clearRect(0, 0, W(), H());
      for (const p of parts) {
        p.vy += 0.28 * dpr;
        p.vx *= 0.99;
        p.vy *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.spin;
        g.save();
        g.globalAlpha = Math.max(0, 1 - Math.max(0, t - 1800) / 900);
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillStyle = p.color;
        if (p.round) {
          g.beginPath();
          g.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          g.fill();
        } else {
          g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        }
        g.restore();
      }
      if (t < 2800) frame = requestAnimationFrame(tick);
      else g.clearRect(0, 0, W(), H());
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [pieces]);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] h-full w-full" />;
}
