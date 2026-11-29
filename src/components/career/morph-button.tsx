"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import "@/styles/career.css";

/**
 * A submit button that becomes its own progress: while `busy` its face shrinks from a pill to a circle with a ring turning
 * inside, and when `done` the circle turns green and draws a check (shape morphing). The label keeps its place in the
 * layout (it only fades), so nothing around the button moves. The face is a separate layer, so the focus ring stays a pill.
 * `busyLabel` is what screen readers get while busy; the same words are also shown by the caller in a visible status line.
 */
export function MorphButton({ busy = false, done = false, busyLabel, children, className = "", ...rest }: {
  busy?: boolean;
  done?: boolean;
  busyLabel: string;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children">) {
  const state = done ? "done" : busy ? "busy" : "idle";
  return (
    <button
      {...rest}
      type="submit"
      disabled={busy || done || rest.disabled}
      aria-busy={busy}
      data-state={state}
      className={`cr-morph ${className}`}
    >
      <span className="cr-morph-face" aria-hidden="true" />
      <span className="cr-morph-label" aria-hidden={busy || undefined}>{children}</span>
      {busy && <span className="sr-only">{busyLabel}</span>}
      <span className="cr-morph-icon" data-k="busy" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="cr-ring">
          <path d="M12 3a9 9 0 1 0 9 9" />
        </svg>
      </span>
      <span className="cr-morph-icon" data-k="done" aria-hidden="true">
        {done && (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="cr-check">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
    </button>
  );
}
