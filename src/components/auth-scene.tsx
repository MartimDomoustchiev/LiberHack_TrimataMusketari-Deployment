"use client";

import { useEffect, useRef } from "react";
import "@/styles/auth.css";

/**
 * The calm scene behind the story panel: soft blobs that drift, a ring and a tile that bob, and (on devices with a
 * pointer) a slight parallax so the layers sit at different depths. Purely decorative; it is skipped for
 * reduced-motion users and on touch screens.
 */
export function AuthScene() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    const host = root?.parentElement;
    if (!root || !host) return;
    if (!window.matchMedia("(hover: hover)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = host.getBoundingClientRect();
        root.style.setProperty("--mx", String(((event.clientX - r.left) / r.width - 0.5) * 2));
        root.style.setProperty("--my", String(((event.clientY - r.top) / r.height - 0.5) * 2));
      });
    };
    const leave = () => {
      cancelAnimationFrame(raf);
      root.style.setProperty("--mx", "0");
      root.style.setProperty("--my", "0");
    };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div ref={ref} className="as-scene" aria-hidden="true">
      <div className="as-layer" style={{ left: "-4rem", top: "-4rem", ["--d" as string]: 22 }}>
        <span className="as-a block h-64 w-64 rounded-full bg-[#dfbfa0]/15 blur-3xl" />
      </div>
      <div className="as-layer" style={{ right: "-2.5rem", bottom: "-5rem", ["--d" as string]: 30 }}>
        <span className="as-b block h-64 w-64 rounded-full bg-[#a16d54]/25 blur-3xl" />
      </div>
      <div className="as-layer" style={{ left: "2.5rem", bottom: "6rem", ["--d" as string]: 14 }}>
        <span className="as-a block h-32 w-32 rounded-full bg-[#dfbfa0]/10 blur-3xl" />
      </div>
      <div className="as-layer" style={{ right: "3rem", top: "5rem", ["--d" as string]: 38 }}>
        <span className="as-bob block h-16 w-16 rounded-full border-2 border-[#f6ece1]/20" style={{ ["--dur" as string]: "11s" }} />
      </div>
      <div className="as-layer" style={{ right: "30%", top: "46%", ["--d" as string]: 26 }}>
        <span className="as-bob block h-9 w-9 rounded-xl bg-[#f6ece1]/10" style={{ ["--dur" as string]: "8s", ["--r" as string]: "14deg" }} />
      </div>
      <div className="as-layer" style={{ left: "38%", top: "10%", ["--d" as string]: 18 }}>
        <span className="as-bob block h-2.5 w-2.5 rounded-full bg-[#f6ece1]/30" style={{ ["--dur" as string]: "7s" }} />
      </div>
    </div>
  );
}
