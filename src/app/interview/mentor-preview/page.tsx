import { notFound } from "next/navigation";
import { MentorPanel } from "@/components/coach/mentor-panel";
import { PageHeader } from "@/components/ui";
import { buildMentorInput, fallbackMentorReview } from "@/lib/coach/mentor";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import {
  mentorAiReviewFixture,
  mentorAttemptFixture,
  mentorAttemptId,
} from "../../../../tests/fixtures/v3/mentor-attempt";
import { mentorLessonFixture, mentorLessonId } from "../../../../tests/fixtures/v3/mentor-lesson";

/** Preview the mentor's fictional reviews with v3 enabled in development. */
export default async function MentorPreviewPage() {
  if (process.env.NODE_ENV === "production" || !isV3Enabled()) notFound();
  const { lang, t } = await getT();
  const activity = mentorLessonFixture(lang);
  const { concepts } = activity.lesson;
  const lessonInput = buildMentorInput(activity);
  const exerciseInput = buildMentorInput({ ...activity, attempt: mentorAttemptFixture });

  return (
    <>
      <PageHeader title={t.coach.previewTitle} />
      <div className="grid items-start gap-6 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted">{t.coach.previewAi}</p>
          <MentorPanel
            lang={lang}
            lessonId={mentorLessonId}
            attemptId={mentorAttemptId}
            concepts={concepts}
            result={{ ok: true, source: "ai", review: mentorAiReviewFixture[lang] }}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted">{t.coach.previewFallback}</p>
          <MentorPanel
            lang={lang}
            lessonId={mentorLessonId}
            attemptId={mentorAttemptId}
            concepts={concepts}
            result={{ ok: true, source: "fallback", review: fallbackMentorReview(exerciseInput, lang) }}
          />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-muted">{t.coach.previewLesson}</p>
          <MentorPanel
            lang={lang}
            lessonId={mentorLessonId}
            result={{ ok: true, source: "fallback", review: fallbackMentorReview(lessonInput, lang) }}
          />
        </div>
      </div>
    </>
  );
}
