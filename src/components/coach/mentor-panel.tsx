import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { Card, Skeleton, Tag } from "@/components/ui";
import type { MentorReviewResult } from "@/lib/coach/mentor";
import { mentorPersona } from "@/lib/coach/persona";
import type { Concept } from "@/lib/contracts";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";
import { MentorAvatar } from "./mentor-avatar";

type MentorPanelProps = {
  lessonId: string;
  attemptId?: string | null;
  lang: Lang;
  result?: MentorReviewResult;
  loading?: boolean;
  concepts?: readonly Concept[];
  nextActionHref?: string;
  prefetchNextAction?: boolean;
};

const actionRow = "flex min-h-11 items-center gap-3 rounded-xl bg-brand-soft px-4 py-3 text-flame-ink";
const actionLink = `${actionRow} hover:brightness-95 focus-visible:outline-2 focus-visible:outline-brand`;

/** Show feedback or loading state supplied by the v3 lesson or exercise player. */
export function MentorPanel({ lang, result, loading, concepts, nextActionHref, prefetchNextAction }: MentorPanelProps) {
  const headingId = useId();
  if (!loading && !result) return null;

  const copy = coachCopy[lang];
  const persona = mentorPersona[lang];
  const labels = new Map(concepts?.map(({ tag, label }) => [tag, label]));
  const success = result?.ok ? result : null;

  return (
    <section aria-labelledby={headingId} aria-busy={loading || undefined}>
      <Card className="stagger space-y-4">
        <div className="flex items-center gap-3">
          <MentorAvatar active={loading} />
          <div>
            <h2 id={headingId} className="text-lg font-bold text-heading">{persona.name}</h2>
            <p className="text-sm text-muted">{persona.tagline}</p>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            <p role="status" className="text-sm text-muted">{copy.loading}</p>
            {/* the shape of the review that is coming, so nothing moves when it arrives */}
            <div aria-hidden="true" className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        ) : success ? (
          <>
            {success.source === "fallback" && (
              <p className="text-xs font-medium text-muted">{copy.fallback}</p>
            )}
            <p className="wrap-break-word text-sm leading-relaxed">{success.review.summary}</p>
            {success.review.strengths.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-heading">{copy.strengths}</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-foreground">
                  {success.review.strengths.map((strength) => <li key={strength}>{strength}</li>)}
                </ul>
              </div>
            )}
            {success.review.weakConcepts.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-bold text-heading">{copy.weakConcepts}</h3>
                <ul className="flex flex-wrap gap-2" role="list">
                  {success.review.weakConcepts.map((tag, i) => (
                    <li key={tag} className="tick-pop" style={{ animationDelay: `${300 + i * 60}ms` }}><Tag tone="night">{labels.get(tag) ?? tag}</Tag></li>
                  ))}
                </ul>
              </div>
            )}
            {nextActionHref ? (
              <Link href={nextActionHref} prefetch={prefetchNextAction} className={actionLink}>
                <NextStep label={copy.nextAction} action={success.review.nextAction} />
              </Link>
            ) : (
              <div className={actionRow}>
                <NextStep label={copy.nextAction} action={success.review.nextAction} />
              </div>
            )}
          </>
        ) : result?.ok === false ? (
          <p role="status" className="text-sm text-muted">{result.error}</p>
        ) : null}
      </Card>
    </section>
  );
}

function NextStep({ label, action }: { label: string; action: string }) {
  return (
    <>
      <ArrowRight size={18} className="shrink-0" aria-hidden="true" />
      <div className="min-w-0 text-sm wrap-break-word">
        <p className="font-bold">{label}</p>
        <p>{action}</p>
      </div>
    </>
  );
}
