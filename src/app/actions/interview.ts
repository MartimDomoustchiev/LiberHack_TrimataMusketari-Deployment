"use server";

import { revalidatePath } from "next/cache";
import { evaluateInterview, nextInterviewQuestion } from "@/lib/ai/interviewer";
import { takeAiQuota } from "@/lib/ai/usage";
import {
  INTERVIEW_ANSWER_LIMIT,
  INTERVIEW_MAX_QUESTIONS,
  INTERVIEW_MIN_QUESTIONS,
  type InterviewActionResult,
  interviewGateReason,
  type InterviewFailureReason,
} from "@/lib/coach/interview";
import {
  checkInterviewData,
  interviewGateMessage,
  interviewSchemaMissing,
  interviewSessionView,
  isInterviewId,
  loadInterviewMaterials,
  readInterviewResult,
  readInterviewSession,
  readInterviewState,
  readOwnedChapters,
  savedInterviewView,
  syncInterviewEvidence,
  type InterviewReader,
} from "@/lib/coach/interview-server";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { InterviewTurn } from "@/lib/contracts/interview";
import { getT, type Dict, type Lang } from "@/lib/i18n/server";
import { requireOnboarded } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

type ActionContext = InterviewReader & { lang: Lang; t: Dict; copy: Dict["coach"]["interview"] };
type LoadedSession = NonNullable<Awaited<ReturnType<typeof readInterviewSession>>>;

class InterviewAiError extends Error {}

async function withInterviewAction(
  run: (context: ActionContext) => Promise<InterviewActionResult>,
): Promise<InterviewActionResult> {
  const { lang, t } = await getT();
  const copy = t.coach.interview;
  if (!isV3Enabled()) return { ok: false, error: copy.unavailable, reason: "unavailable" };
  const { supabase, user, profile } = await requireOnboarded();
  if (!isLearnerRole(profile.role)) return { ok: false, error: copy.unavailable, reason: "unavailable" };

  try {
    return await run({ supabase, userId: user.id, lang, t, copy });
  } catch (error) {
    if (error instanceof InterviewAiError) return { ok: false, error: copy.aiError, reason: "ai_error" };
    if (interviewSchemaMissing(error)) return { ok: false, error: copy.soon, reason: "soon" };
    return { ok: false, error: copy.actionError, reason: "failed" };
  }
}

async function runModel<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    throw new InterviewAiError();
  }
}

async function quotaError({ supabase, userId, t, copy }: ActionContext): Promise<{ error: string; reason: InterviewFailureReason } | null> {
  const quota = await takeAiQuota(supabase, userId, "interview", t);
  if (quota.ok) return null;
  return quota.message === t.ai.quota ? { error: copy.quota, reason: "quota" } : { error: quota.message, reason: "failed" };
}

async function recoverResult(context: ActionContext, chapterId: string, sessionId: string) {
  const result = await readInterviewResult(context, chapterId, sessionId);
  if (!result) return { ok: false, error: context.copy.changed, reason: "changed" } as const;

  await syncInterviewEvidence(context, result);
  return { ok: true, saved: savedInterviewView(result) } as const;
}

async function loadTurn(context: ActionContext, sessionId: string) {
  if (!isInterviewId(sessionId)) return null;
  const session = await readInterviewSession(context, sessionId);
  if (!session) return null;

  const [chapter] = await readOwnedChapters(context, session.chapter_id);
  if (!chapter) return null;

  const state = await readInterviewState(context, chapter);
  const current = state.session?.id === session.id ? state.session : session;
  return { session: current, chapter, state };
}

function sessionChanged({ copy }: ActionContext, session: LoadedSession | null): InterviewActionResult {
  if (session) return { ok: false, error: copy.changed, reason: "changed", session: interviewSessionView(session) };
  return { ok: false, error: copy.changed, reason: "changed" };
}

/** Open or resume the caller's interview for an eligible chapter, or return its saved result. */
export async function startInterview(chapterId: string): Promise<InterviewActionResult> {
  return withInterviewAction(async (context) => {
    const { lang, userId, copy } = context;
    if (!isInterviewId(chapterId)) return { ok: false, error: copy.notOwned, reason: "not_owned" };
    const [chapter] = await readOwnedChapters(context, chapterId);
    if (!chapter) return { ok: false, error: copy.notOwned, reason: "not_owned" };

    const state = await readInterviewState(context, chapter);
    const { eligibility, latest, session, steps } = state;
    if (latest && (eligibility.kind === "passed" || eligibility.kind === "cooldown")) {
      return recoverResult(context, chapter.id, latest.id);
    }
    if (eligibility.kind !== "ready") return { ok: false, error: interviewGateMessage(eligibility, lang), reason: interviewGateReason(eligibility) };
    if (session) return { ok: true, session: interviewSessionView(session) };

    const materials = await loadInterviewMaterials(context, chapter, steps, lang);
    if (!materials) return { ok: false, error: copy.noMaterials, reason: "no_materials" };
    const quota = await takeAiQuota(context.supabase, userId, "interview", context.t);
    if (!quota.ok) return { ok: false, error: quota.message, reason: quota.message === context.t.ai.quota ? "quota" : "failed" };

    const question = await runModel(() => nextInterviewQuestion([], materials, lang, 1));
    if (!question) throw new InterviewAiError();
    const { data: sessionId, error } = await createAdminClient().rpc("open_interview_session", {
      p_user_id: userId,
      p_chapter_id: chapter.id,
      p_lang: lang,
      p_question: question,
    });
    checkInterviewData(error);
    if (!sessionId) {
      const current = await readInterviewState(context, chapter);
      const { eligibility, latest } = current;
      if (latest && (eligibility.kind === "passed" || eligibility.kind === "cooldown")) {
        return recoverResult(context, chapter.id, latest.id);
      }
      if (eligibility.kind !== "ready") {
        return { ok: false, error: interviewGateMessage(eligibility, lang), reason: interviewGateReason(eligibility) };
      }
      return { ok: false, error: copy.changed, reason: "changed" };
    }

    const opened = await readInterviewSession(context, sessionId);
    if (!opened) return { ok: false, error: copy.changed, reason: "changed" };
    if (opened.status === "finished") return recoverResult(context, chapter.id, opened.id);
    return { ok: true, session: interviewSessionView(opened) };
  });
}

/** Accept one capped answer for the displayed question number and return the canonical chat state. */
export async function answerInterview(
  sessionId: string,
  answer: string,
  questionNumber: number,
): Promise<InterviewActionResult> {
  return withInterviewAction(async (context) => {
    const { userId, copy, lang } = context;
    if (typeof answer !== "string" || answer.length > INTERVIEW_ANSWER_LIMIT || !answer.trim()) {
      return { ok: false, error: copy.answerLength(INTERVIEW_ANSWER_LIMIT), reason: "answer_length" };
    }

    const turn = await loadTurn(context, sessionId);
    if (!turn) return { ok: false, error: copy.notOwned, reason: "not_owned" };
    const { session, chapter, state } = turn;
    if (session.status === "finished") return recoverResult(context, chapter.id, session.id);
    if (state.eligibility.kind !== "ready") {
      return { ok: false, error: interviewGateMessage(state.eligibility, lang), reason: interviewGateReason(state.eligibility) };
    }
    if (session.question_count !== questionNumber || session.transcript.at(-1)?.role !== "interviewer") {
      return sessionChanged(context, state.session);
    }

    const candidateTurn: InterviewTurn = { role: "candidate", content: answer.trim() };
    const transcript = [...session.transcript, candidateTurn];
    let questionCount = session.question_count;
    const materials = await loadInterviewMaterials(context, chapter, state.steps, session.lang);
    if (!materials) return { ok: false, error: copy.noMaterials, reason: "no_materials" };
    const quota = await quotaError(context);
    if (quota) return { ok: false, error: quota.error, reason: quota.reason };

    if (questionCount < INTERVIEW_MAX_QUESTIONS) {
      const next = await runModel(() =>
        nextInterviewQuestion(transcript, materials, session.lang, questionCount + 1),
      );
      if (next) {
        transcript.push({ role: "interviewer", content: next });
        questionCount += 1;
      }
    }

    const { data, error } = await createAdminClient().from("interview_sessions")
      .update({ transcript, question_count: questionCount, updated_at: new Date().toISOString() })
      .eq("id", session.id).eq("user_id", userId).eq("chapter_id", chapter.id)
      .eq("status", "active").eq("revision", session.revision)
      .select("id").maybeSingle();
    checkInterviewData(error);

    if (data) return { ok: true, session: { id: session.id, transcript, questionCount } };

    const current = await readInterviewSession(context, session.id);
    if (current?.status === "finished") return recoverResult(context, chapter.id, session.id);
    return sessionChanged(context, current);
  });
}

/** Evaluate a completed owned session, publish it once, and record evidence if it passed. */
export async function finishInterview(sessionId: string): Promise<InterviewActionResult> {
  return withInterviewAction(async (context) => {
    const { userId, copy, lang } = context;
    const turn = await loadTurn(context, sessionId);
    if (!turn) return { ok: false, error: copy.notOwned, reason: "not_owned" };
    const { session, chapter, state } = turn;
    if (session.status === "finished") return recoverResult(context, chapter.id, session.id);
    if (state.eligibility.kind !== "ready") {
      return { ok: false, error: interviewGateMessage(state.eligibility, lang), reason: interviewGateReason(state.eligibility) };
    }
    if (session.question_count < INTERVIEW_MIN_QUESTIONS || session.transcript.at(-1)?.role !== "candidate") {
      return { ok: false, error: copy.incomplete, reason: "incomplete", session: interviewSessionView(session) };
    }

    const materials = await loadInterviewMaterials(context, chapter, state.steps, session.lang);
    if (!materials) return { ok: false, error: copy.noMaterials, reason: "no_materials" };
    const quota = await quotaError(context);
    if (quota) return { ok: false, error: quota.error, reason: quota.reason };

    const evaluation = await runModel(() => evaluateInterview(session.transcript, materials, session.lang));
    const { error } = await createAdminClient().rpc("finish_interview_session", {
      p_user_id: userId,
      p_chapter_id: chapter.id,
      p_session_id: session.id,
      p_revision: session.revision,
      p_scores: evaluation.scores,
      p_improvements: evaluation.improvements,
      p_verdict: evaluation.verdict,
    });
    checkInterviewData(error);

    const result = await recoverResult(context, chapter.id, session.id);
    if (result.ok) {
      revalidatePath("/interview");
      revalidatePath("/path");
    }
    return result;
  });
}
