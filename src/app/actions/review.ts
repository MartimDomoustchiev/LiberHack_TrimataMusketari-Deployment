"use server";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateReviewTest } from "@/lib/ai/review";
import { takeAiQuota } from "@/lib/ai/usage";
import {
  buildReviewPlan, gradeReviewAnswer, presentReview, reviewEvidence,
  type AnswerReviewResult, type ReviewAnswer, type ReviewFailure, type ReviewFailureReason,
  type ReviewPlan, type ReviewState, type ReviewTarget, type StartReviewResult,
} from "@/lib/coach/review";
import { loadReviewTargets, reviewAttemptResults, type ReviewAttemptRow } from "@/lib/coach/review-context";
import { openReviewPlan, sealReviewPlan } from "@/lib/coach/review-storage";
import type { AttemptResult } from "@/lib/contracts";
import { recordSkillEvidence } from "@/lib/contracts/evidence";
import { isLearnerRole } from "@/lib/coach/roles";
import { isV3Enabled } from "@/lib/contracts/flags";
import type { Dict, Lang } from "@/lib/i18n/dictionaries";
import { getT } from "@/lib/i18n/server";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const reviewColumns = "id, attempt_id, questions, results";
const generationWindow = 45_000;
const evidenceWindow = 120_000;

type Context = { supabase: SupabaseClient; userId: string; t: Dict };
type Preparation = { token: string; expiresAt: number; fallback: string | null };
type EvidenceStatus = "pending" | "done" | { expiresAt: number };
type ProgressUpdate = { answers: ReviewAnswer[]; evidence: EvidenceStatus };
type Progress = ProgressUpdate & { version: string };
type ReviewRow = {
  id: string;
  attempt_id: string;
  questions: string | Preparation;
  results: Progress | null;
};

const pendingStarts = new Map<string, Promise<StartReviewResult>>();

function failure(t: Dict, reason: ReviewFailureReason): ReviewFailure {
  return { ok: false, reason, error: t.coach.review[reason] };
}

function errorCode(error: unknown) {
  return error && typeof error === "object" && "code" in error ? error.code : undefined;
}

function readFailure(t: Dict, error: unknown) {
  const code = errorCode(error);
  return failure(t, code === "PGRST205" || code === "42P01" ? "notReady" : "retry");
}

async function reviewContext(id: string) {
  const { t } = await getT();
  if (!isV3Enabled()) return failure(t, "unavailable");
  const { supabase, user, profile } = await requireUser();
  if (!isLearnerRole(profile.role)) return failure(t, "unavailable");
  if (typeof id !== "string" || !uuid.test(id)) return failure(t, "notFound");
  return { supabase, userId: user.id, t };
}

async function findReview({ supabase, userId }: Context, field: "id" | "attempt_id", value: string) {
  const { data, error } = await supabase.from("review_tests")
    .select(reviewColumns)
    .eq("user_id", userId)
    .eq(field, value)
    .maybeSingle<ReviewRow>();
  if (error) throw error;
  return data;
}

async function saveProgress(
  { userId }: Context, row: ReviewRow, progress: ProgressUpdate, passed: boolean,
) {
  const results = { ...progress, version: randomUUID() };
  const update = createAdminClient().from("review_tests")
    .update({ results, passed })
    .eq("id", row.id)
    .eq("user_id", userId);
  const filtered = row.results === null
    ? update.is("results", null)
    : update.eq("results->>version", row.results.version);
  const { data, error } = await filtered.select("id").maybeSingle();
  if (error) throw error;
  return data ? results : null;
}

async function publishPlan(
  { userId }: Context, reviewTestId: string, token: string, sealed: string,
) {
  const { data, error } = await createAdminClient().from("review_tests")
    .update({ questions: sealed })
    .eq("id", reviewTestId)
    .eq("user_id", userId)
    .eq("questions->>token", token)
    .select(reviewColumns)
    .maybeSingle<ReviewRow>();
  if (error) throw error;
  return data;
}

async function clearPreparation({ userId }: Context, reviewTestId: string, token: string) {
  const { error } = await createAdminClient().from("review_tests")
    .delete()
    .eq("id", reviewTestId)
    .eq("user_id", userId)
    .eq("questions->>token", token);
  if (error) throw error;
}

function seal({ userId }: Context, attemptId: string, plan: ReviewPlan) {
  return sealReviewPlan(plan, { userId, attemptId }, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

function open({ userId }: Context, row: ReviewRow & { questions: string }) {
  const audience = { userId, attemptId: row.attempt_id };
  return openReviewPlan(row.questions, audience, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

async function finishEvidence(context: Context, row: ReviewRow, plan: ReviewPlan, state: ReviewState) {
  const { userId } = context;
  const { results } = row;
  if (!results || results.evidence === "done" || state.status !== "complete") return;
  const { summary } = state;
  const items = reviewEvidence(plan, summary, row.id);
  if (items.length === 0) return;
  if (typeof results.evidence === "object" && results.evidence.expiresAt > Date.now()) return;

  // Claim the evidence write before inserting. Stable refs also cover a lost insert response on retry.
  const evidence = { expiresAt: Date.now() + evidenceWindow };
  const claim = await saveProgress(context, row, { ...results, evidence }, summary.passed);
  if (!claim) return;
  const claimed = { ...row, results: claim };
  try {
    const { data, error } = await createAdminClient().from("skill_evidence")
      .select("ref_id")
      .eq("user_id", userId)
      .eq("evidence_source", "review")
      .in("ref_id", items.map(({ refId }) => refId!));
    if (error) throw error;

    const savedRefs = new Set((data ?? []).map(({ ref_id }) => ref_id));
    const remaining = items.filter(({ refId }) => !savedRefs.has(refId));
    if (Date.now() >= evidence.expiresAt) return;
    if (remaining.length > 0) await recordSkillEvidence(userId, remaining);
    await saveProgress(context, claimed, { ...results, evidence: "done" }, summary.passed);
  } catch (error) {
    await saveProgress(context, claimed, { ...results, evidence: "pending" }, summary.passed);
    throw error;
  }
}

async function presentSaved(context: Context, row: ReviewRow): Promise<StartReviewResult> {
  const { questions } = row;
  if (typeof questions === "string") {
    const plan = open(context, { ...row, questions });
    const state = presentReview(plan, row.results?.answers ?? [], row.id);
    await finishEvidence(context, row, plan, state);
    return { ok: true, state };
  }
  if (questions.expiresAt > Date.now()) return failure(context.t, "preparing");
  if (!questions.fallback) {
    await clearPreparation(context, row.id, questions.token);
    return failure(context.t, "notReady");
  }
  const published = await publishPlan(context, row.id, questions.token, questions.fallback);
  if (published) return presentSaved(context, published);
  const winner = await findReview(context, "id", row.id);
  return winner && typeof winner.questions === "string"
    ? presentSaved(context, winner)
    : failure(context.t, "retry");
}

async function prepareReview(context: Context, attemptId: string): Promise<StartReviewResult> {
  const { supabase, userId, t } = context;
  const saved = await findReview(context, "attempt_id", attemptId);
  if (saved) return presentSaved(context, saved);

  const { data: attempt, error } = await supabase.from("lesson_attempts")
    .select("id, lesson_id, results, created_at")
    .eq("user_id", userId)
    .eq("id", attemptId)
    .maybeSingle<ReviewAttemptRow>();
  if (error) throw error;
  if (!attempt) return failure(t, "notFound");

  const results = reviewAttemptResults.safeParse(attempt.results);
  if (!results.success || results.data.length === 0) return failure(t, "notReady");
  const activity = await loadReviewTargets(supabase, userId, attempt, results.data);
  if (!activity || activity.targets.some((target) => !target)) return failure(t, "notReady");
  if (activity.targets.length === 0) return { ok: true, state: { status: "clean" } };

  const { lang } = activity;
  const targets = activity.targets.filter((target): target is ReviewTarget => target !== null);
  const fallback = buildReviewPlan(targets, lang);
  const preparation: Preparation = {
    token: randomUUID(),
    expiresAt: Date.now() + generationWindow,
    fallback: fallback ? seal(context, attempt.id, fallback) : null,
  };
  // The unique attempt ID elects one quota caller, even across app instances.
  const { data: reservation, error: reserveError } = await createAdminClient().from("review_tests")
    .insert({ user_id: userId, attempt_id: attempt.id, questions: preparation })
    .select(reviewColumns)
    .single<ReviewRow>();
  if (reserveError?.code === "23505") {
    const winner = await findReview(context, "attempt_id", attempt.id);
    return winner ? presentSaved(context, winner) : failure(t, "retry");
  }
  if (reserveError) throw reserveError;
  if (!reservation) return failure(t, "retry");

  const generated = await tryGenerate(context, targets, results.data, lang);
  const plan = generated && buildReviewPlan(targets, lang, generated);
  const sealed = plan ? seal(context, attempt.id, plan) : preparation.fallback;
  if (!sealed) {
    await clearPreparation(context, reservation.id, preparation.token);
    return failure(t, "notReady");
  }

  const published = await publishPlan(context, reservation.id, preparation.token, sealed);
  if (published) return presentSaved(context, published);
  const winner = await findReview(context, "id", reservation.id);
  return winner ? presentSaved(context, winner) : failure(t, "retry");
}

async function tryGenerate(
  { supabase, userId, t }: Context,
  targets: ReviewTarget[],
  results: AttemptResult[],
  lang: Lang,
) {
  try {
    const quota = await takeAiQuota(supabase, userId, "review", t);
    return quota.ok ? await generateReviewTest(targets, results, lang) : null;
  } catch {
    return null;
  }
}

/** Start or resume the signed-in learner's review for an exercise attempt. */
export async function startReviewTest(attemptId: string): Promise<StartReviewResult> {
  const context = await reviewContext(attemptId);
  if ("ok" in context) return context;

  const key = `${context.userId}:${attemptId.toLowerCase()}`;
  const pending = pendingStarts.get(key);
  if (pending) return pending;
  const request = prepareReview(context, attemptId).catch((error: unknown) => readFailure(context.t, error));
  pendingStarts.set(key, request);
  try {
    return await request;
  } finally {
    pendingStarts.delete(key);
  }
}

/** Grade and persist one answer. Repeated requests return the outcome of the stored choice. */
export async function answerReviewQuestion(
  reviewTestId: string, questionId: string, chosen: number,
): Promise<AnswerReviewResult> {
  const context = await reviewContext(reviewTestId);
  if ("ok" in context) return context;
  const { t } = context;
  if (typeof questionId !== "string" || !/^[1-6]-(first|follow-up)$/.test(questionId)) {
    return failure(t, "invalidAnswer");
  }
  try {
    for (let tries = 0; tries < 3; tries++) {
      const row = await findReview(context, "id", reviewTestId);
      if (!row) return failure(t, "notFound");
      const { questions, results } = row;
      if (typeof questions !== "string") return failure(t, "preparing");

      const plan = open(context, { ...row, questions });
      const before = results?.answers ?? [];
      const grade = gradeReviewAnswer(plan, before, questionId, chosen, new Date().toISOString());
      if (!grade) return failure(t, "invalidAnswer");

      const answers = grade.isNew ? [...before, grade.answer] : before;
      const state = presentReview(plan, answers, row.id);
      if (grade.isNew) {
        const passed = state.status === "complete" && state.summary.passed;
        const progress = await saveProgress(context, row, { answers, evidence: "pending" }, passed);
        if (!progress) continue;
        row.results = progress;
      }
      await finishEvidence(context, row, plan, state);
      return { ok: true, state, feedback: grade.feedback };
    }
    return failure(t, "retry");
  } catch (error) {
    return readFailure(t, error);
  }
}
