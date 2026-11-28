import {
  passesInterview,
  type InterviewResult,
  type InterviewSkillScore,
  type InterviewTurn,
} from "@/lib/contracts/interview";
import type { JobLevel } from "@/lib/contracts/jobs";
import { EVIDENCE_LEVEL, type SkillEvidence, type SkillKey } from "@/lib/contracts/skills";

export const INTERVIEW_ANSWER_LIMIT = 1500;
export const INTERVIEW_MIN_QUESTIONS = 8;
export const INTERVIEW_MAX_QUESTIONS = 12;
export const INTERVIEW_COOLDOWN_MS = 12 * 60 * 60 * 1000;

export type InterviewEligibility =
  | { kind: "not_owned" }
  | { kind: "locked"; stepsLeft: number }
  | { kind: "ready" }
  | { kind: "cooldown"; retryAt: number }
  | { kind: "passed" };

export type InterviewGateState = InterviewEligibility | { kind: "active" | "soon" | "error" };

export type InterviewLesson = { id: string; title: string; skills: SkillKey[] };
export type InterviewChapterContext = {
  title: string;
  goal: string;
  level: JobLevel;
  targetJob: string;
  skills: SkillKey[];
  lessons: InterviewLesson[];
};

export type InterviewSession = {
  id: string;
  transcript: InterviewTurn[];
  questionCount: number;
};

export type SavedInterview = {
  result: InterviewResult;
  retryAt: number | null;
  retryHours: number;
};

/**
 * Why an interview action refused, next to the text to show in `error`. Screens that must decide what to offer (the phone
 * app: "Try again" only helps for `ai_error`, `failed` and `changed`) read this instead of the localized text.
 */
export const INTERVIEW_FAILURE_REASONS = [
  "unavailable", "not_owned", "locked", "cooldown", "passed", "no_materials", "quota", "ai_error", "soon",
  "changed", "incomplete", "answer_length", "failed",
] as const;
export type InterviewFailureReason = (typeof INTERVIEW_FAILURE_REASONS)[number];

/** The reason for a refusal that comes from the interview gate (the states interviewGateMessage words). */
export function interviewGateReason(state: InterviewGateState): InterviewFailureReason {
  switch (state.kind) {
    case "not_owned":
    case "locked":
    case "cooldown":
    case "passed":
      return state.kind;
    default:
      return "failed";
  }
}

export type InterviewActionResult =
  | { ok: true; session: InterviewSession }
  | { ok: true; saved: SavedInterview }
  | { ok: false; error: string; reason?: InterviewFailureReason; session?: InterviewSession };

export type InterviewEvaluation = {
  scores: readonly { skill: string; score: number }[];
  verdict: string;
  improvements: readonly { lessonId: string; action: string }[];
};

/** Decide whether the owner can start or resume an interview at the given time. */
export function interviewEligibility(input: {
  owned: boolean;
  stepsDone: number;
  stepsTotal: number;
  testOut: boolean;
  passed: boolean;
  lastFinishedAt: number | null;
  now: number;
}): InterviewEligibility {
  if (!input.owned) return { kind: "not_owned" };
  if (input.passed) return { kind: "passed" };

  const stepsLeft = input.stepsTotal - input.stepsDone;
  if (!input.testOut && (input.stepsTotal === 0 || stepsLeft > 0)) return { kind: "locked", stepsLeft };

  if (input.lastFinishedAt !== null) {
    const retryAt = input.lastFinishedAt + INTERVIEW_COOLDOWN_MS;
    if (retryAt > input.now) return { kind: "cooldown", retryAt };
  }

  return { kind: "ready" };
}

/** Drop unrecognized or invalid entries and compute the verdict across all expected chapter skills. */
export function sanitizeInterviewEvaluation(
  evaluation: InterviewEvaluation,
  chapterSkills: readonly SkillKey[],
  lessons: readonly Pick<InterviewLesson, "id">[],
): InterviewResult {
  const expected = new Map<string, SkillKey>(chapterSkills.map((skill) => [skill, skill]));
  const bySkill = new Map<SkillKey, number>();

  for (const { skill, score } of evaluation.scores) {
    const key = expected.get(skill);
    if (!key || !Number.isFinite(score) || score < 0 || score > 100) continue;
    bySkill.set(key, Math.min(score, bySkill.get(key) ?? score));
  }

  const scores: InterviewSkillScore[] = [];
  for (const skill of expected.values()) {
    const score = bySkill.get(skill);
    if (score !== undefined) scores.push({ skill, score });
  }

  const allowedLessons = new Set(lessons.map(({ id }) => id));
  const improvements: InterviewResult["improvements"] = [];
  const actions = new Set<string>();
  for (const { lessonId, action } of evaluation.improvements) {
    const text = action.trim().slice(0, 500);
    if (!allowedLessons.has(lessonId) || !text || actions.has(text)) continue;
    actions.add(text);
    improvements.push({ lessonId, action: text });
    if (improvements.length === 3) break;
  }

  const passed = scores.length === expected.size && passesInterview(scores);
  return { scores, improvements, verdict: passed ? "passed" : "not_yet" };
}

/** Produce evidence only for a passing result, keyed to its finished interview for safe retries. */
export function interviewEvidence(result: InterviewResult, interviewId: string): SkillEvidence[] {
  if (result.verdict !== "passed" || !passesInterview(result.scores)) return [];

  return result.scores.map(({ skill }) => ({
    skill,
    level: EVIDENCE_LEVEL.interview,
    source: "interview",
    refId: `chapter-interview:${interviewId}`,
  }));
}
