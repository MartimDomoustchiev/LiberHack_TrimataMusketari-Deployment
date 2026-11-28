import { notFound } from "next/navigation";
import { InterviewChat } from "@/components/coach/interview-chat";
import { InterviewResultPanel } from "@/components/coach/interview-result";
import { PageHeader } from "@/components/ui";
import { sanitizeInterviewEvaluation } from "@/lib/coach/interview";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import {
  interviewChapterFixture,
  interviewChapterId,
  interviewSessionId,
} from "../../../../tests/fixtures/v3/interview-chapter";
import {
  interviewEvaluationFixture,
  interviewTranscriptFixture,
} from "../../../../tests/fixtures/v3/interview-transcripts";

/** Preview the interview chat and both verdicts using fictional data in development. */
export default async function InterviewPreviewPage() {
  if (process.env.NODE_ENV === "production" || !isV3Enabled()) notFound();
  const { lang, t } = await getT();
  const chapter = interviewChapterFixture(lang);
  const transcript = interviewTranscriptFixture(lang, "strong").slice(0, 7);
  const [passed, notYet] = (["strong", "weak"] as const).map((strength) =>
    sanitizeInterviewEvaluation(interviewEvaluationFixture(lang, strength), chapter.skills, chapter.lessons),
  );

  return (
    <>
      <PageHeader title={t.coach.interview.preview} subtitle={chapter.title} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <InterviewChat
          chapterId={interviewChapterId}
          lang={lang}
          preview
          initialSession={{ id: interviewSessionId, transcript, questionCount: 4 }}
        />
        <div className="space-y-4">
          <InterviewResultPanel lang={lang} saved={{ result: passed, retryAt: null, retryHours: 0 }} />
          <InterviewResultPanel
            lang={lang}
            saved={{ result: notYet, retryAt: Date.UTC(2026, 10, 29, 22), retryHours: 12 }}
          />
        </div>
      </div>
    </>
  );
}
