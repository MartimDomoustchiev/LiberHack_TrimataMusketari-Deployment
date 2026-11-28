import Link from "next/link";
import { notFound } from "next/navigation";
import { InterviewChat } from "@/components/coach/interview-chat";
import { InterviewResultPanel } from "@/components/coach/interview-result";
import { btnGhost, Card, PageHeader } from "@/components/ui";
import type { InterviewSession, SavedInterview } from "@/lib/coach/interview";
import {
  interviewGateMessage,
  interviewSchemaMissing,
  interviewSessionView,
  isInterviewId,
  readInterviewState,
  readOwnedChapters,
  savedInterviewView,
  syncInterviewEvidence,
  type InterviewReader,
} from "@/lib/coach/interview-server";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import { getT, type Lang } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";

type ChapterScreen =
  | { kind: "message"; title?: string; message: string }
  | { kind: "result"; title: string; saved: SavedInterview }
  | { kind: "chat"; title: string; session?: InterviewSession; previous?: SavedInterview };

async function readChapterScreen(
  reader: InterviewReader,
  chapterId: string,
  lang: Lang,
): Promise<ChapterScreen> {
  let title: string | undefined;
  try {
    const [chapter] = await readOwnedChapters(reader, chapterId);
    if (!chapter) return { kind: "message", message: interviewGateMessage({ kind: "not_owned" }, lang) };

    title = chapter.title;
    const { eligibility, session, latest } = await readInterviewState(reader, chapter);
    if (latest && (eligibility.kind === "passed" || eligibility.kind === "cooldown")) {
      await syncInterviewEvidence(reader, latest);
      return { kind: "result", title, saved: savedInterviewView(latest) };
    }
    if (eligibility.kind === "ready") {
      return {
        kind: "chat",
        title,
        session: session ? interviewSessionView(session) : undefined,
        previous: latest ? savedInterviewView(latest) : undefined,
      };
    }
    return { kind: "message", title, message: interviewGateMessage(eligibility, lang) };
  } catch (error) {
    const kind = interviewSchemaMissing(error) ? "soon" : "error";
    return { kind: "message", title, message: interviewGateMessage({ kind }, lang) };
  }
}

/** Show an owned chapter's gate, in-progress interview, or recorded result. */
export default async function ChapterInterviewPage({ params }: PageProps<"/interview/[chapterId]">) {
  if (!isV3Enabled()) notFound();
  const { chapterId } = await params;
  if (!isInterviewId(chapterId)) notFound();
  const { supabase, user, profile } = await requireOnboarded();
  if (!isLearnerRole(profile.role)) notFound();

  const { lang, t } = await getT();
  const back = <Link href="/interview" className={btnGhost}>{t.coach.interview.back}</Link>;
  const screen = await readChapterScreen({ supabase, userId: user.id }, chapterId, lang);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={screen.title ?? t.nav.interview} action={back} />
      {screen.kind === "message" && <Card><p className="text-sm text-muted">{screen.message}</p></Card>}
      {screen.kind === "result" && <InterviewResultPanel lang={lang} saved={screen.saved} />}
      {screen.kind === "chat" && (
        <InterviewChat
          chapterId={chapterId}
          lang={lang}
          initialSession={screen.session}
          previous={screen.previous}
        />
      )}
    </div>
  );
}
