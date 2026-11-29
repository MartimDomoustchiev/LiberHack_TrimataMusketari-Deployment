"use client";

import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import "@/styles/auth.css";

export type MorphState = "idle" | "busy" | "done";

/**
 * A button that changes shape while it works (ui-principles #11): the label fades, the pill closes to a round spinner,
 * and a finished save draws a check before the pill springs back. The layout box never changes (the idle and the
 * pending label share one grid cell), so nothing around it jumps. `aria-busy` is set while busy and the pending label
 * is what a screen reader hears. The caller decides when it is disabled (it should be, while busy).
 */
export function MorphButton({
  state,
  pendingLabel,
  children,
  className,
  type = "submit",
  ...rest
}: { state: MorphState; pendingLabel?: ReactNode; children: ReactNode; className: string; ref?: Ref<HTMLButtonElement> } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "className"
>) {
  const busy = state === "busy";
  return (
    <button {...rest} type={type} aria-busy={busy} data-morph="" data-state={state} className={`sb relative ${className}`}>
      <span className="sb-labels">
        <span className="sb-idle" aria-hidden={(busy && pendingLabel != null) || undefined}>{children}</span>
        {pendingLabel != null && <span className="sb-pend" aria-hidden={!busy || undefined}>{pendingLabel}</span>}
      </span>
      <span className="sb-glyph" aria-hidden="true">
        <svg className="sb-spin" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <circle cx="12" cy="12" r="9" opacity="0.25" />
          <path d="M21 12a9 9 0 0 0-9-9" />
        </svg>
        <svg className="sb-check" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7" pathLength={1} />
        </svg>
      </span>
    </button>
  );
}
