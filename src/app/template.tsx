import type { ReactNode } from "react";

/**
 * A template is re-created on every navigation (a layout is not), so the page rises into place each time you go
 * somewhere: 300ms, ease-out, transform and opacity only (see .page-enter in globals.css). Under reduced motion it just shows.
 */
export default function Template({ children }: { children: ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
