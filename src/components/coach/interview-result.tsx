import Link from "next/link";
import { ScoreRow } from "@/components/coach/score-row";
import { Confetti } from "@/components/learn/game/confetti";
import { Later } from "@/components/learn/game/later";
import { Card, Tag } from "@/components/ui";
import type { SavedInterview } from "@/lib/coach/interview";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";

/**
 * Show the verdict, skill scores, linked improvements, and retry window. The scores roll up and their bars fill; a pass
 * that was just earned (`celebrate`) also gets a burst of confetti, so an older result opened later stays calm.
 */
export function InterviewResultPanel({ saved, lang, celebrate = false }: { saved: SavedInterview; lang: Lang; celebrate?: boolean }) {
  const copy = coachCopy[lang].interview;
  const { result, retryHours } = saved;
  const passed = result.verdict === "passed";

  return (
    <Card className="scale-in space-y-5">
      {celebrate && passed && <Later ms={350}><Confetti pieces={110} /></Later>}
      <div className="space-y-2">
        <h2 className="tick-pop inline-block origin-left" style={{ animationDelay: "120ms" }}><Tag tone={passed ? "lagoon" : "sun"}>{passed ? copy.passed : copy.notYet}</Tag></h2>
        {retryHours > 0 && <p className="text-sm text-muted">{copy.cooldown(retryHours)}</p>}
      </div>
      <div>
        <h3 className="font-bold text-heading">{copy.scores}</h3>
        <dl className="mt-2 divide-y divide-border">
          {result.scores.map(({ skill, score }, index) => <ScoreRow key={skill} skill={skill} score={score} index={index} />)}
        </dl>
      </div>
      {result.improvements.length > 0 && (
        <div>
          <h3 className="font-bold text-heading">{copy.improvements}</h3>
          <ul className="stagger mt-2 space-y-2">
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
