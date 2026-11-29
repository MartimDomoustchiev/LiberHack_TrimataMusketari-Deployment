import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { deletePath } from "@/app/actions/path";
import { ConfirmDelete } from "@/components/confirm-delete";
import { CompatBar } from "@/components/career/compat-bar";
import { Card, Tag, btn } from "@/components/ui";
import type { CareerCardData } from "@/lib/career/careers-core";
import "@/styles/career.css";
import type { CareerDict } from "@/lib/i18n/career";

/**
 * The career the user chose. The card shows only what matters first: the % and the next things to learn. Everything
 * else (strengths, all gaps, the note) sits under "More info". TODAY choosing only records the goal (see
 * src/lib/career/handoff.ts), and the button goes to the path page. `showPath` is false for people without a path
 * (the path page is for young people only). Server component.
 */
export function CareerChosen({ career, c, showPath = true, pathId = null }: {
  career: CareerCardData;
  c: CareerDict;
  showPath?: boolean;
  /** The person's path for this career, if there is one: it can be deleted from here. */
  pathId?: string | null;
}) {
  return (
    <section aria-labelledby="career-chosen" className="rise rounded-2xl border border-accent/40 bg-brand-soft p-4 sm:p-6">
      <p id="career-chosen" className="text-xs font-bold text-flame-ink">
        {c.careers.chosenTitle}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <h2 className="min-w-0 font-heading text-2xl font-bold break-words text-heading">{career.title}</h2>
        <Tag tone="lagoon">{c.careers.levels[career.level]}</Tag>
      </div>

      {career.compat && (
        <div className="mt-3">
          <Card className="bg-surface">
            <CompatBar view="summary" compat={career.compat} labels={c.compat.bar} sinceStart={career.since} />
          </Card>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-3">
        {showPath && (
          <Link href="/path" className={`${btn} cr-3d w-full`}>
            {c.careers.goToPath}
          </Link>
        )}
        {career.compat && (
          <details className="group open:col-span-3">
            <summary className="flex min-h-11 w-full cursor-pointer list-none items-center justify-center gap-2 rounded-full border border-border bg-surface px-5 text-sm font-bold text-heading transition hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
              {c.careers.moreInfo}
              <ChevronDown size={16} aria-hidden="true" className="transition group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-3">
              <Card className="bg-surface">
                <CompatBar view="details" maxGaps={8} compat={career.compat} labels={c.compat.bar} strengthNotes={career.notes} />
              </Card>
              {showPath && <p className="text-sm text-muted">{c.careers.chosenNote}</p>}
            </div>
          </details>
        )}
        {pathId && (
          <ConfirmDelete
            action={deletePath.bind(null, pathId)}
            label={c.careers.deletePath}
            text={c.careers.deletePath}
            confirmLabel={c.careers.deletePathConfirm}
            fill
          />
        )}
      </div>
    </section>
  );
}
