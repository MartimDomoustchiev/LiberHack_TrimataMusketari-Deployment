import { EVIDENCE_LEVEL, type AttemptResult, type Concept, type ExerciseQuestion, type SkillEvidence } from "@/lib/contracts";
import { lessonXp, sofiaDay } from "@/lib/quiz";

export const UNANSWERED = -1;
export const MAX_READING_SECONDS = 7200;
export const MAX_REPLAYS = 200;
const MAX_ANSWERS_JSON = 1024;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isLessonId(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && UUID.test(value);
}

export function parseExerciseAnswers(json: unknown, questions: readonly ExerciseQuestion[]): number[] | null {
  if (typeof json !== "string" || json.length > MAX_ANSWERS_JSON) return null;
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length > questions.length) return null;
  if (!value.every((answer, i) => Number.isInteger(answer) && answer >= UNANSWERED && answer < questions[i].options.length)) return null;
  return value;
}

export function scoreExercise(questions: readonly ExerciseQuestion[], answers: readonly number[]) {
  const results: AttemptResult[] = questions.map(({ id, answer, concept }, index) => {
    const chosen = answers[index] ?? UNANSWERED;
    return { questionId: id, chosen, correct: chosen === answer, concept };
  });
  return { results, correct: results.filter((result) => result.correct).length, total: results.length };
}

export function masteredConcepts(results: readonly AttemptResult[]): Set<string> {
  const byConcept = new Map<string, boolean>();
  for (const { concept, correct } of results) {
    byConcept.set(concept, correct && (byConcept.get(concept) ?? true));
  }
  return new Set([...byConcept].filter(([, mastered]) => mastered).map(([tag]) => tag));
}

export function lessonSkillEvidence(concepts: readonly Concept[], lessonId: string): SkillEvidence[] {
  return [...new Set(concepts.map(({ skill }) => skill))].filter(Boolean)
    .map((skill) => ({ skill, source: "lesson", level: EVIDENCE_LEVEL.lesson, refId: lessonId }));
}

export function exerciseSkillEvidence(concepts: readonly Concept[], results: readonly AttemptResult[], attemptId: string): SkillEvidence[] {
  const mastered = masteredConcepts(results);
  return [...new Set(concepts.filter(({ tag }) => mastered.has(tag)).map(({ skill }) => skill))].filter(Boolean)
    .map((skill) => ({ skill, source: "exercise", level: EVIDENCE_LEVEL.exercise, refId: attemptId }));
}

export function exerciseXp(
  correct: number, total: number, replay: boolean,
  recent: readonly { xp: number; created_at: string }[], now: Date,
): number {
  const today = sofiaDay(now);
  const earnedToday = recent.reduce((sum, attempt) => sum + (sofiaDay(attempt.created_at) === today ? attempt.xp : 0), 0);
  return lessonXp(correct, total, { replay, earnedToday });
}

export function stepIsFinished(lessons: readonly { lesson_attempts: readonly { id: string }[] }[]): boolean {
  return lessons.length > 0 && lessons.every(({ lesson_attempts }) => lesson_attempts.length > 0);
}

/**
 * Arguments for finish_v3_exercise() (migration 20261129000052), which saves an exercise in one transaction.
 * The XP rule stays here: both candidate values are sent (first attempt, replay) and the database picks one under a
 * per-user lock and applies the daily cap. Evidence goes without a ref id: the database uses the new attempt's id.
 */
export function finishRpcArgs(input: {
  userId: string;
  lessonId: string;
  concepts: readonly Concept[];
  score: { results: AttemptResult[]; correct: number; total: number };
  dailyCap: number;
}) {
  const { correct, total, results } = input.score;
  return {
    p_user: input.userId,
    p_lesson: input.lessonId,
    p_results: results,
    p_correct: correct,
    p_total: total,
    p_xp_first: lessonXp(correct, total),
    p_xp_replay: lessonXp(correct, total, { replay: true }),
    p_daily_cap: input.dailyCap,
    p_evidence: exerciseSkillEvidence(input.concepts, results, "").map(({ skill, level, source }) => ({ skill, level, source })),
  };
}
