import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  INTERVIEW_COOLDOWN_MS,
  interviewEligibility,
  interviewEvidence,
  type InterviewChapterContext,
  type InterviewGateState,
  type InterviewLesson,
  type InterviewSession,
  type SavedInterview,
} from "@/lib/coach/interview";
import { recordSkillEvidence } from "@/lib/contracts/evidence";
import type { InterviewResult, InterviewTurn } from "@/lib/contracts/interview";
import type { JobLevel } from "@/lib/contracts/jobs";
import { normalizeSkill } from "@/lib/contracts/skills";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type InterviewReader = { supabase: SupabaseClient; userId: string };
export type OwnedChapter = {
  id: string;
  path_id: string;
  title: string;
  goal: string;
  job_level: JobLevel;
  test_out: boolean;
  paths: { dream: string; target_job_id: string | null };
};
type ChapterStep = { id: string; done: boolean };
type ChapterLesson = {
  id: string;
  step_id: string;
  sort_order: number;
  title: string;
  lang: Lang;
  concepts: unknown;
  saved_concepts: unknown;
};
type SessionRow = {
  id: string;
  chapter_id: string;
  lang: Lang;
  transcript: InterviewTurn[];
  question_count: number;
  revision: number;
  status: "active" | "finished";
};
type ResultRow = {
  id: string;
  scores: InterviewResult["scores"];
  improvements: InterviewResult["improvements"];
  verdict: InterviewResult["verdict"];
  passed: boolean;
  created_at: string;
};

const sessionFields = "id, chapter_id, lang, transcript, question_count, revision, status";
const resultFields = "id, scores, improvements, verdict, passed, created_at";
const INTERVIEW_LESSON_LIMIT = 36;
const INTERVIEW_SKILL_LIMIT = 12;

class InterviewDataError extends Error {}

function databaseCode(error: unknown): string | undefined {
  if (typeof error === "object" && error && "code" in error && typeof error.code === "string") {
    return error.code;
  }
}

/** Raise a data error for the read or write boundary to localize. */
export function checkInterviewData(error: { code: string } | null): void {
  if (error) throw new InterviewDataError("Interview data request failed", { cause: error });
}

/** Recognize schema-cache and database errors while migration 19 is pending. */
export function interviewSchemaMissing(error: unknown): boolean {
  const code = databaseCode(error instanceof Error ? error.cause : error);
  return ["PGRST205", "42P01", "PGRST202", "42883", "PGRST204", "42703"].some((missing) => missing === code);
}

/** Check the shape of an untrusted chapter or session ID before querying. */
export function isInterviewId(value: unknown): value is string {
  return typeof value === "string" && uuid.test(value);
}

/** Read only chapters whose row and parent path both belong to this learner. */
export async function readOwnedChapters({ supabase, userId }: InterviewReader, chapterId?: string) {
  const query = supabase.from("path_chapters")
    .select("id, path_id, title, goal, job_level, test_out, paths!inner(dream, target_job_id)")
    .eq("user_id", userId)
    .eq("paths.user_id", userId)
    .order("sort_order");
  if (chapterId) query.eq("id", chapterId);
  const { data, error } = await query.returns<OwnedChapter[]>();
  checkInterviewData(error);
  return data ?? [];
}

/** Read an owned session, including finished ones so retries can recover their saved result. */
export async function readInterviewSession({ supabase, userId }: InterviewReader, sessionId: string) {
  const { data, error } = await supabase.from("interview_sessions")
    .select(sessionFields)
    .eq("user_id", userId)
    .eq("id", sessionId)
    .maybeSingle<SessionRow>();
  checkInterviewData(error);
  return data;
}

/** Read the result of one specific session for the verified owner. */
export async function readInterviewResult(
  { supabase, userId }: InterviewReader,
  chapterId: string,
  sessionId: string,
) {
  const { data, error } = await supabase.from("chapter_interviews")
    .select(resultFields)
    .eq("user_id", userId)
    .eq("chapter_id", chapterId)
    .eq("id", sessionId)
    .maybeSingle<ResultRow>();
  checkInterviewData(error);
  return data;
}

/** Read completion, retry timing, and any resumable interview for an owned chapter. */
export async function readInterviewState({ supabase, userId }: InterviewReader, chapter: OwnedChapter) {
  const [active, finished, steps] = await Promise.all([
    supabase.from("interview_sessions").select(sessionFields)
      .eq("user_id", userId).eq("chapter_id", chapter.id).eq("status", "active").maybeSingle<SessionRow>(),
    supabase.from("chapter_interviews").select(resultFields)
      .eq("user_id", userId).eq("chapter_id", chapter.id)
      .order("passed", { ascending: false }).order("created_at", { ascending: false })
      .order("id", { ascending: false }).limit(1).maybeSingle<ResultRow>(),
    supabase.from("path_steps").select("id, done")
      .eq("path_id", chapter.path_id).eq("chapter_id", chapter.id).returns<ChapterStep[]>(),
  ]);

  checkInterviewData(active.error ?? finished.error ?? steps.error);
  const chapterSteps = steps.data ?? [];
  const eligibility = interviewEligibility({
    owned: true,
    stepsDone: chapterSteps.filter((step) => step.done).length,
    stepsTotal: chapterSteps.length,
    testOut: chapter.test_out,
    passed: finished.data?.passed ?? false,
    lastFinishedAt: finished.data ? Date.parse(finished.data.created_at) : null,
    now: Date.now(),
  });
  return { eligibility, session: active.data, latest: finished.data, steps: chapterSteps };
}

function conceptSkills(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((concept: unknown) => {
    if (!concept || typeof concept !== "object" || !("skill" in concept)) return [];
    if (typeof concept.skill !== "string") return [];
    const skill = normalizeSkill(concept.skill);
    return skill ? [skill] : [];
  });
}

/** Load canonical chapter skills and valid lesson links in the session's language where available. */
export async function loadInterviewMaterials(
  { supabase, userId }: InterviewReader,
  chapter: OwnedChapter,
  steps: ChapterStep[],
  lang: Lang,
): Promise<InterviewChapterContext | null> {
  if (!steps.length) return null;

  const { data: lessons, error } = await supabase.from("path_lessons")
    .select("id, step_id, sort_order, title, lang, concepts, saved_concepts:lesson_content->concepts")
    .eq("user_id", userId)
    .in("step_id", steps.map(({ id }) => id))
    .order("step_id").order("sort_order").order("lang")
    .returns<ChapterLesson[]>();
  checkInterviewData(error);

  const byPosition = new Map<string, InterviewLesson>();
  for (const lesson of lessons ?? []) {
    const key = `${lesson.step_id}:${lesson.sort_order}`;
    if (byPosition.has(key) && lesson.lang !== lang) continue;
    const skills = conceptSkills(lesson.concepts);
    byPosition.set(key, {
      id: lesson.id,
      title: lesson.title,
      skills: skills.length ? skills : conceptSkills(lesson.saved_concepts),
    });
  }

  const chosenLessons = [...byPosition.values()];
  const coverage = new Map<InterviewLesson["skills"][number], number>();
  for (const lesson of chosenLessons) {
    for (const skill of new Set(lesson.skills)) coverage.set(skill, (coverage.get(skill) ?? 0) + 1);
  }
  let skills = [...coverage.keys()];
  if (!skills.length) return null;
  // Focus the interview on the most practised skills and keep a valid improvement link for each.
  if (skills.length > INTERVIEW_SKILL_LIMIT) {
    skills = skills.sort((a, b) => coverage.get(b)! - coverage.get(a)!).slice(0, INTERVIEW_SKILL_LIMIT);
  }
  const allowed = new Set(skills);
  const representativeLessons = skills.flatMap((skill) => chosenLessons.find((lesson) => lesson.skills.includes(skill)) ?? []);
  const selected = chosenLessons.length > INTERVIEW_LESSON_LIMIT
    ? [...new Set([...representativeLessons, ...chosenLessons])].slice(0, INTERVIEW_LESSON_LIMIT)
    : chosenLessons;

  const targetJobId = chapter.paths.target_job_id;
  const job = targetJobId
    ? await supabase.from("job_profiles").select("title")
      .eq("id", targetJobId).maybeSingle<{ title: string }>()
    : null;
  if (job) checkInterviewData(job.error);

  return {
    title: chapter.title,
    goal: chapter.goal,
    level: chapter.job_level,
    targetJob: job?.data?.title || chapter.paths.dream,
    skills,
    lessons: selected.map((lesson) => ({ ...lesson, skills: [...new Set(lesson.skills)].filter((skill) => allowed.has(skill)) })),
  };
}

/** Return only the fields the chat needs from its canonical session. */
export function interviewSessionView(row: SessionRow): InterviewSession {
  return { id: row.id, transcript: row.transcript, questionCount: row.question_count };
}

/** Restore the displayed result and retry time from its saved completion time. */
export function savedInterviewView(row: ResultRow): SavedInterview {
  const { scores, improvements, verdict } = row;
  const retryAt = row.passed ? null : Date.parse(row.created_at) + INTERVIEW_COOLDOWN_MS;
  return {
    result: { scores, improvements, verdict },
    retryAt,
    retryHours: retryAt ? Math.max(0, Math.ceil((retryAt - Date.now()) / 3_600_000)) : 0,
  };
}

/** Retry recording any missing evidence for a persisted passing session. */
export async function syncInterviewEvidence({ supabase, userId }: InterviewReader, saved: ResultRow) {
  const items = interviewEvidence(savedInterviewView(saved).result, saved.id);
  if (!items.length) return;

  // Day 0 results have no session or evidence receipt managed by this feature.
  const session = await readInterviewSession({ supabase, userId }, saved.id);
  if (!session || session.status !== "finished") return;

  const readMissing = async () => {
    const { data, error } = await supabase.from("skill_evidence")
      .select("skill")
      .eq("user_id", userId)
      .eq("evidence_source", "interview")
      .eq("ref_id", items[0].refId)
      .returns<{ skill: string }[]>();
    checkInterviewData(error);
    const existing = new Set(data?.map(({ skill }) => skill));
    return items.filter(({ skill }) => !existing.has(skill));
  };

  const missing = await readMissing();
  if (!missing.length) return;
  try {
    await recordSkillEvidence(userId, missing);
  } catch (error) {
    // The whole insert is atomic. A competing retry may have stored it first.
    if (!(error instanceof Error) || databaseCode(error.cause) !== "23505" || (await readMissing()).length) {
      throw error;
    }
  }
}

/** Explain the chapter gate's current state in the page's language. */
export function interviewGateMessage(
  state: InterviewGateState,
  lang: Lang,
  now = Date.now(),
): string {
  const copy = coachCopy[lang].interview;
  switch (state.kind) {
    case "not_owned": return copy.notOwned;
    case "locked": return state.stepsLeft ? copy.stepsLeft(state.stepsLeft) : copy.noSteps;
    case "cooldown": return copy.cooldown(Math.max(1, Math.ceil((state.retryAt - now) / 3_600_000)));
    case "passed": return copy.passed;
    case "ready": return copy.ready;
    case "active": return copy.active;
    case "soon": return copy.soon;
    case "error": return copy.readError;
  }
}
