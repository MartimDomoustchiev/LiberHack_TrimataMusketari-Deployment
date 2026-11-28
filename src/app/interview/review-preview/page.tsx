import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ReviewTest } from "@/components/coach/review-test";
import { PageHeader } from "@/components/ui";
import {
  buildReviewPlan, gradeReviewAnswer, presentReview,
  type AnswerReviewResult, type ReviewAnswer, type StartReviewResult,
} from "@/lib/coach/review";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { cleanAttemptId, reviewTargets } from "../../../../tests/fixtures/v3/review-lesson";

const sessions = new Map<string, ReviewAnswer[]>();
const previewLimit = 50;

function requirePreview() {
  if (process.env.NODE_ENV === "production" || !isV3Enabled()) notFound();
}

/** Preview a fictional interactive review, its follow-up, and a clean exercise in development. */
export default async function ReviewPreviewPage() {
  requirePreview();
  const { lang, t } = await getT();
  const copy = t.coach.review;
  const attemptId = randomUUID();

  async function startFixtureAction(id: string): Promise<StartReviewResult> {
    "use server";
    requirePreview();
    if (id === cleanAttemptId) return { ok: true, state: { status: "clean" } };
    const { t } = await getT();
    const plan = buildReviewPlan(reviewTargets(lang, ["median", "outlier", "range"]), lang);
    if (id !== attemptId || !plan) return { ok: false, reason: "notFound", error: t.coach.review.notFound };
    if (!sessions.has(id)) {
      if (sessions.size >= previewLimit) sessions.delete(sessions.keys().next().value!);
      sessions.set(id, []);
    }
    return { ok: true, state: presentReview(plan, sessions.get(id)!, id) };
  }

  async function answerFixtureAction(
    id: string, questionId: string, chosen: number,
  ): Promise<AnswerReviewResult> {
    "use server";
    requirePreview();
    const { t } = await getT();
    const plan = buildReviewPlan(reviewTargets(lang, ["median", "outlier", "range"]), lang);
    const answers = sessions.get(id);
    if (id !== attemptId || !answers || !plan) {
      return { ok: false, reason: "notFound", error: t.coach.review.notFound };
    }
    const grade = gradeReviewAnswer(plan, answers, questionId, chosen, new Date().toISOString());
    if (!grade) return { ok: false, reason: "invalidAnswer", error: t.coach.review.invalidAnswer };
    if (grade.isNew) answers.push(grade.answer);
    return { ok: true, state: presentReview(plan, answers, id), feedback: grade.feedback };
  }

  return (
    <>
      <PageHeader title={copy.previewTitle} />
      <div className="grid items-start gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted">{copy.previewExercise}</p>
          <p className="text-sm text-muted">{copy.previewHint}</p>
          <ReviewTest
            lang={lang}
            attemptId={attemptId}
            startAction={startFixtureAction}
            answerAction={answerFixtureAction}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted">{copy.previewClean}</p>
          <ReviewTest lang={lang} attemptId={cleanAttemptId} startAction={startFixtureAction} />
        </div>
      </div>
    </>
  );
}
