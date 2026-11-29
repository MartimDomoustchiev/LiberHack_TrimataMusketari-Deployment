import { notFound } from "next/navigation";
import { InterviewGateStatus } from "@/components/coach/interview-gate";
import { Card, PageHeader } from "@/components/ui";
import {
  interviewSchemaMissing,
  readInterviewState,
  readOwnedChapters,
} from "@/lib/coach/interview-server";
import type { InterviewGateState } from "@/lib/coach/interview";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";
import { isLearnerRole } from "@/lib/coach/roles";

/** List the current learner's chapters with their interview status. */
export default async function InterviewPage() {
  if (!isV3Enabled()) notFound();
  const { supabase, user, profile } = await requireOnboarded();
  if (!isLearnerRole(profile.role)) notFound();

  const { lang, t } = await getT();
  const copy = t.coach.interview;
  const reader = { supabase, userId: user.id };
  let cards: { id: string; title: string; state: InterviewGateState }[] = [];
  let message = "";
  try {
    const chapters = await readOwnedChapters(reader);
    cards = await Promise.all(chapters.map(async (chapter) => {
      let state: InterviewGateState;
      try {
        const { eligibility, session } = await readInterviewState(reader, chapter);
        state = eligibility.kind === "ready" && session ? { kind: "active" } : eligibility;
      } catch (error) {
        state = { kind: interviewSchemaMissing(error) ? "soon" : "error" };
      }
      return { id: chapter.id, title: chapter.title, state };
    }));
    if (!cards.length) message = copy.empty;
  } catch (error) {
    message = interviewSchemaMissing(error) ? copy.soon : copy.readError;
  }

  return (
    <>
      <PageHeader title={t.nav.interview} subtitle={copy.subtitle} />
      {message && <Card><p className="text-sm text-muted">{message}</p></Card>}
      <ul className="stagger space-y-3">
        {cards.map(({ id, title, state }) => (
          <li key={id}>
            <Card className="space-y-2">
              <h2 className="text-lg font-bold text-heading">{title}</h2>
              <InterviewGateStatus chapterId={id} lang={lang} state={state} />
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
