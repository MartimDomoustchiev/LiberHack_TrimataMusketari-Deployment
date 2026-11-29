import type { ReactNode } from "react";
import type { CareerDict } from "@/lib/i18n/career";

/** "Your paths": the person's paths, always shown, with their count in the heading. Server component. */
export function PathsMenu({ count, c, children }: { count: number; c: CareerDict; children: ReactNode }) {
  return (
    <section aria-label={c.careers.pathsTitle} className="space-y-4">
      <h2 className="font-heading text-lg font-bold text-heading">
        {c.careers.pathsTitle} ({count})
      </h2>
      {children}
    </section>
  );
}
