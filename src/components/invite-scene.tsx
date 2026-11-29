import type { ReactNode } from "react";
import "@/styles/jobs.css";

/** Soft chat bubbles that drift behind an empty state, so an empty page feels like an invitation. Decorative. */
export function InviteScene({ children }: { children: ReactNode }) {
  return (
    <div className="jb-scene">
      <div className="jb-floaters" aria-hidden="true"><i /><i /><i /><i /></div>
      {children}
    </div>
  );
}
