import Link from "next/link";
import { btn } from "@/components/ui";
import type { InterviewGateState } from "@/lib/coach/interview";
import {
  interviewGateMessage,
  interviewSchemaMissing,
  isInterviewId,
  readInterviewState,
  readOwnedChapters,
} from "@/lib/coach/interview-server";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import { coachCopy } from "@/lib/i18n/coach";
import { getLang, type Lang } from "@/lib/i18n/server";
import { getOptionalUser } from "@/lib/session";

/** Render the status and link for a chapter whose gate has already been loaded. */
export function InterviewGateStatus({ chapterId, lang, state }: {
  chapterId: string;
  lang: Lang;
  state: InterviewGateState;
}) {
  const copy = coachCopy[lang].interview;
  const actions: Partial<Record<InterviewGateState["kind"], string>> = {
    ready: copy.start, active: copy.resume, passed: copy.viewResult, cooldown: copy.viewResult,
  };
  const action = actions[state.kind];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted">{interviewGateMessage(state, lang)}</p>
      {action && <Link className={btn} href={`/interview/${chapterId}`}>{action}</Link>}
    </div>
  );
}

/** Read and show the signed-in youth's interview gate at the end of a path chapter. */
export async function InterviewGate({ chapterId, lang }: { chapterId: string; lang?: Lang }) {
  if (!isV3Enabled()) return null;
  const { supabase, user, profile } = await getOptionalUser();
  if (!user || !isLearnerRole(profile?.role)) return null;

  const reader = { supabase, userId: user.id };
  const language = lang ?? await getLang();
  let state: InterviewGateState = { kind: "not_owned" };
  try {
    const [chapter] = isInterviewId(chapterId) ? await readOwnedChapters(reader, chapterId) : [];
    if (chapter) {
      const { eligibility, session } = await readInterviewState(reader, chapter);
      state = eligibility.kind === "ready" && session ? { kind: "active" } : eligibility;
    }
  } catch (error) {
    state = { kind: interviewSchemaMissing(error) ? "soon" : "error" };
  }
  return <InterviewGateStatus chapterId={chapterId} lang={language} state={state} />;
}
