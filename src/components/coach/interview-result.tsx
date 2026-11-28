import Link from "next/link";
import { Card, Tag } from "@/components/ui";
import type { SavedInterview } from "@/lib/coach/interview";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";

/** Show the verdict, skill scores, linked improvements, and retry window. */
export function InterviewResultPanel({ saved, lang }: { saved: SavedInterview; lang: Lang }) {
  const copy = coachCopy[lang].interview;
  const { result, retryHours } = saved;
  const passed = result.verdict === "passed";

  return (
    <Card className="space-y-5">
      <div className="space-y-2">
        <h2><Tag tone={passed ? "lagoon" : "sun"}>{passed ? copy.passed : copy.notYet}</Tag></h2>
        {retryHours > 0 && <p className="text-sm text-muted">{copy.cooldown(retryHours)}</p>}
      </div>
      <div>
        <h3 className="font-bold text-heading">{copy.scores}</h3>
        <dl className="mt-2 divide-y divide-border">
          {result.scores.map(({ skill, score }) => (
            <div key={skill} className="flex justify-between gap-4 py-2 text-sm">
              <dt className="min-w-0 wrap-break-word">{skill}</dt>
              <dd className="shrink-0 font-semibold tabular-nums">{score} / 100</dd>
            </div>
          ))}
        </dl>
      </div>
      {result.improvements.length > 0 && (
        <div>
          <h3 className="font-bold text-heading">{copy.improvements}</h3>
          <ul className="mt-2 space-y-2">
            {result.improvements.map(({ lessonId, action }) => (
              <li key={action}>
                <Link
                  href={`/learn/${lessonId}`}
                  className="text-sm font-medium wrap-break-word text-heading underline underline-offset-4"
                >
                  {action}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
