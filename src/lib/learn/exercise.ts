import { EVIDENCE_LEVEL, type AttemptResult, type Concept, type ExerciseAnswer, type SkillEvidence } from "@/lib/contracts";
import { lessonXp, sofiaDay } from "@/lib/quiz";
import type { StoredExerciseQuestion } from "./content";
import { distinctIndexes, isClosedQuestion, MAX_ANSWERS_JSON, QUESTION_LIMITS, TASK_PASS_SCORE, typedMatches, validExerciseText } from "./questions";

export const UNANSWERED = -1;
export const MAX_READING_SECONDS = 7200;
export const MAX_REPLAYS = 200;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function isLessonId(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && UUID.test(value);
}

function validAnswer(answer: unknown, question: StoredExerciseQuestion): answer is ExerciseAnswer {
  if (isClosedQuestion(question)) {
    return typeof answer === "number" && Number.isInteger(answer) && answer >= UNANSWERED && answer < question.options.length;
  }
  switch (question.kind) {
    case "typed": return validExerciseText(answer, QUESTION_LIMITS.typedAnswer);
    case "task": return validExerciseText(answer, QUESTION_LIMITS.taskAnswer);
    case "multi": return Array.isArray(answer) && distinctIndexes(answer, question.options.length);
    case "order": return Array.isArray(answer) && distinctIndexes(answer, question.items.length);
    case "match": return Array.isArray(answer) && distinctIndexes(answer, question.right.length);
  }
}

export function parseExerciseAnswers(json: unknown, questions: readonly StoredExerciseQuestion[]): ExerciseAnswer[] | null {
  if (typeof json !== "string" || json.length > MAX_ANSWERS_JSON) return null;
  try {
    const value: unknown = JSON.parse(json);
    // Older clients can omit trailing, unanswered positions.
    if (!Array.isArray(value) || value.length > questions.length) return null;
    return value.every((answer, index) => validAnswer(answer, questions[index])) ? value : null;
  } catch {
    return null;
  }
}

export function parseTaskSeals(json: unknown): Map<string, string> {
  const seals = new Map<string, string>();
  if (typeof json !== "string" || json.length > MAX_ANSWERS_JSON) return seals;
  try {
    const value: unknown = JSON.parse(json);
    if (!value || typeof value !== "object" || Array.isArray(value)) return seals;
    for (const [id, seal] of Object.entries(value)) {
      if (typeof seal === "string") seals.set(id, seal);
    }
  } catch {
    // An unreadable seal is equivalent to an absent one.
  }
  return seals;
}

export function scoreExercise(
  questions: readonly StoredExerciseQuestion[], answers: readonly ExerciseAnswer[],
  taskScore?: (questionId: string, answer: string) => number | undefined,
) {
  const results: AttemptResult[] = [];
  for (const [index, question] of questions.entries()) {
    const answer = answers[index];
    const base = { questionId: question.id, concept: question.concept };
    if (isClosedQuestion(question)) {
      const chosen = typeof answer === "number" ? answer : UNANSWERED;
      results.push({ ...base, chosen, correct: chosen === question.answer });
      continue;
    }

    const result = { ...base, chosen: UNANSWERED };
    if (question.kind === "typed" || question.kind === "task") {
      const response = typeof answer === "string" ? answer : "";
      if (question.kind === "typed") {
        results.push({ ...result, response, correct: typedMatches(response, question.accepted) });
      } else {
        const score = response.trim() ? taskScore?.(question.id, response) : undefined;
        if (score !== undefined) results.push({ ...result, response, score, correct: score >= TASK_PASS_SCORE });
      }
      continue;
    }

    const response = Array.isArray(answer) ? answer : [];
    if (question.kind === "multi") {
      const correct = response.length === question.correct.length && question.correct.every((i) => response.includes(i));
      results.push({ ...result, response, correct });
    } else if (question.kind === "order") {
      const correct = response.length === question.order.length && question.order.every((item, i) => response[i] === item);
      results.push({ ...result, response, correct });
    } else {
      const matched = question.pairs.filter((right, i) => response[i] === right).length;
      results.push({ ...result, response, score: matched / question.pairs.length, correct: matched === question.pairs.length });
    }
  }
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
