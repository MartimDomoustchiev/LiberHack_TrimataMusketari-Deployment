"use client";

import { useEffect, useState, type ReactNode } from "react";

/** True once `ms` milliseconds have passed (at once for people who prefer less motion). Used to time a reveal after another one. */
export function useAfter(ms: number): boolean {
  const [ready, setReady] = useState(ms <= 0);
  useEffect(() => {
    if (ms <= 0) return;
    const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(() => setReady(true), instant ? 0 : ms);
    return () => window.clearTimeout(t);
  }, [ms]);
  return ready;
}

/** Mounts its children `ms` milliseconds after it appears (confetti that should wait for the stars, for example). */
export function Later({ ms, children }: { ms: number; children: ReactNode }) {
  return useAfter(ms) ? <>{children}</> : null;
}
