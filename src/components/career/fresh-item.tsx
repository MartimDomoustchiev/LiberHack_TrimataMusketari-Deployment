"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import "@/styles/career.css";

/**
 * A list item that knows if it was only just created (in the last 15 seconds): then it slides in from above and a soft
 * highlight fades away, so a new entry is easy to find at the top of the list. An older item shows as it is. The check runs
 * once, when the item first appears, and only adds a class (no state, so nothing re-renders and nothing is announced).
 */
export function FreshItem({ createdAt, children, className = "" }: { createdAt: string | null | undefined; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const made = createdAt ? new Date(createdAt).getTime() : NaN;
    if (Number.isFinite(made) && Date.now() - made < 15_000) ref.current?.classList.add("cr-fresh");
  }, [createdAt]);
  return (
    <li ref={ref} className={className}>
      {children}
    </li>
  );
}
