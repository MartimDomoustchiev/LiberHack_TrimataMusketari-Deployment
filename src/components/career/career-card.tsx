import { chooseCareer } from "@/app/actions/career-careers";
import { CompatBar } from "@/components/career/compat-bar";
import { ChooseCareerButton } from "@/components/career/job-educate-button";
import { Card, Tag } from "@/components/ui";
import type { CareerCardData } from "@/lib/career/careers-core";
import type { CareerDict } from "@/lib/i18n/career";

/**
 * One career: title, level, how well the user fits (the bar), the strengths and the main gaps, and a button to
 * choose it. A role without requirements shows a short note instead of a bar (never a 0%). Server component.
 */
export function CareerCard({ career, c, chosen = false, canChoose = true, headingId }: { career: CareerCardData; c: CareerDict; chosen?: boolean; canChoose?: boolean; headingId: string }) {
  return (
    <Card className="cr-lift flex h-full flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <h3 id={headingId} className="min-w-0 font-heading text-lg font-bold break-words text-heading">
          {career.title}
        </h3>
        <Tag tone="lagoon">{c.careers.levels[career.level]}</Tag>
      </div>

      {career.compat ? (
        <CompatBar compat={career.compat} labels={c.compat.bar} sinceStart={career.since} strengthNotes={career.notes} />
      ) : (
        <p className="text-sm text-muted">{c.careers.noRequirements}</p>
      )}

      <div className="mt-auto">
        {chosen ? (
          <p className="text-sm font-bold text-success">{c.careers.chosenBadge}</p>
        ) : career.id && canChoose ? (
          // the group names the button after its career, so several "Choose this career" buttons are told apart
          <div role="group" aria-labelledby={headingId}>
            <ChooseCareerButton id={career.id} chooseAction={chooseCareer} submitLabel={c.careers.choose} pendingLabel={c.careers.choosing} copy={c.handoff} />
          </div>
        ) : null}
      </div>
    </Card>
  );
}
