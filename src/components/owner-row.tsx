"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import "@/styles/jobs.css";

/**
 * One owner in the list. A new owner slides in; when "Remove" is pressed the row starts leaving at once (the server
 * answers a moment later and the row is gone). If the removal fails the row comes back after a few seconds.
 */
export function OwnerRow({ index, children }: { index: number; children: ReactNode }) {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <li
      className="jb-owner flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface-2 px-4 py-3"
      style={{ "--i": index } as React.CSSProperties}
      data-leaving={leaving}
      onSubmitCapture={() => {
        setLeaving(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setLeaving(false), 4000);
      }}
    >
      {children}
    </li>
  );
}
