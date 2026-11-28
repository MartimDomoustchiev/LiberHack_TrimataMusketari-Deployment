import Link from "next/link";
import { CompatBar } from "@/components/career/compat-bar";
import { Card, Tag, btn } from "@/components/ui";
import type { CareerCardData } from "@/lib/career/careers-core";
import type { CareerDict } from "@/lib/i18n/career";

/**
 * The career the user chose. TODAY choosing only records the goal (see src/lib/career/handoff.ts), so the note says the
 * path stays as it is, and the button goes to the existing path page. `showPath` is false for people without a path
 * (the path page is for young people only). Server component.
 */
export function CareerChosen({ career, c, showPath = true }: { career: CareerCardData; c: CareerDict; showPath?: boolean }) {
  return (
    <section aria-labelledby="career-chosen" className="rounded-2xl border border-accent/40 bg-brand-soft p-4 sm:p-6">
      <p id="career-chosen" className="text-xs font-bold text-flame-ink">
        {c.careers.chosenTitle}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-heading text-2xl font-bold break-words text-heading">{career.title}</h2>
        <Tag tone="lagoon">{c.careers.levels[career.level]}</Tag>
      </div>
      <div className="mt-4">
        {career.compat && (
          <Card className="bg-surface">
            <CompatBar compat={career.compat} labels={c.compat.bar} sinceStart={career.since} strengthNotes={career.notes} />
          </Card>
        )}
      </div>
      {showPath && (
        <>
          <p className="mt-4 text-sm text-muted">{c.careers.chosenNote}</p>
          <Link href="/path" className={`${btn} mt-4`}>
            {c.careers.goToPath}
          </Link>
        </>
      )}
    </section>
  );
}
