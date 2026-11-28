import type { AnyExerciseQuestion, ExerciseAnswer, TaskQuestion } from "@/lib/contracts";
import type { TaskGrade } from "./api";
import { distinctIndexes, isClosedQuestion, QUESTION_LIMITS, TASK_PASS_SCORE, typedMatches, validExerciseText } from "./questions";

// The lesson loader strips the model answer. Only the grading action can reveal it.
export type LevelTask = Omit<TaskQuestion, "modelAnswer">;
export type LevelQuestion = Exclude<AnyExerciseQuestion, TaskQuestion> | LevelTask;
export type GradedTask = { answer: string; grade: TaskGrade; seal: string };
export type TaskChecks = Map<string, "pending" | GradedTask>;

export function displayOrder(size: number): number[] {
  return Array.from({ length: size }, (_, i) => i);
}

export function emptyAnswer(question: LevelQuestion): ExerciseAnswer {
  switch (question.kind) {
    case "multi":
    case "order":
    case "match": return [];
    case "typed":
    case "task": return "";
    default: return -1;
  }
}

export function initialAnswer(question: LevelQuestion): ExerciseAnswer {
  if (question.kind === "order") return displayOrder(question.items.length);
  if (question.kind === "task") return question.starter ?? "";
  return emptyAnswer(question);
}

export function canContinueWithoutCheck(question: LevelQuestion, practiceOnly: boolean): boolean {
  if (isClosedQuestion(question)) return false;
  switch (question.kind) {
    case "multi":
    case "order":
    case "match":
    case "typed": return false;
    case "task": return practiceOnly;
    default: return true;
  }
}

export function isAnswered(question: LevelQuestion, answer: ExerciseAnswer): boolean {
  if (isClosedQuestion(question)) {
    return typeof answer === "number" && Number.isInteger(answer) && answer >= 0 && answer < question.options.length;
  }
  switch (question.kind) {
    case "multi": return Array.isArray(answer) && answer.length > 0 && distinctIndexes(answer, question.options.length);
    case "order": return Array.isArray(answer) && answer.length === question.items.length && distinctIndexes(answer, question.items.length);
    case "match": return Array.isArray(answer) && answer.length === question.left.length && distinctIndexes(answer, question.right.length);
    case "typed": return validExerciseText(answer, QUESTION_LIMITS.typedAnswer) && Boolean(answer.trim());
    case "task": return validExerciseText(answer, QUESTION_LIMITS.taskAnswer) && Boolean(answer.trim());
    default: return false;
  }
}

/** Undefined means this question is excluded from the score. */
export function checkAnswer(question: LevelQuestion, answer: ExerciseAnswer, task?: GradedTask): boolean | undefined {
  if (isClosedQuestion(question)) return isAnswered(question, answer) && answer === question.answer;
  switch (question.kind) {
    case "multi": return Array.isArray(answer) && isAnswered(question, answer) &&
      answer.length === question.correct.length && question.correct.every((index) => answer.includes(index));
    case "order": return Array.isArray(answer) && isAnswered(question, answer) && question.order.every((item, i) => answer[i] === item);
    case "match": return Array.isArray(answer) && isAnswered(question, answer) && question.pairs.every((right, i) => answer[i] === right);
    case "typed": return typeof answer === "string" && isAnswered(question, answer) && typedMatches(answer, question.accepted);
    case "task": return task && task.answer === answer ? task.grade.score >= TASK_PASS_SCORE : undefined;
    default: return undefined;
  }
}

export function rememberFirstAnswer(
  first: ExerciseAnswer[], index: number, answer: ExerciseAnswer, practice: boolean,
): ExerciseAnswer[] {
  if (practice || first[index] !== undefined) return first;
  const next = first.slice();
  next[index] = answer;
  return next;
}

export function gradedTask(checks: ReadonlyMap<string, "pending" | GradedTask>, questionId: string): GradedTask | undefined {
  const entry = checks.get(questionId);
  return entry === "pending" ? undefined : entry;
}

export function buildAnswerPayload(
  questions: readonly LevelQuestion[], first: readonly ExerciseAnswer[], checks: ReadonlyMap<string, "pending" | GradedTask>,
) {
  const seals = new Map<string, string>();
  const answers = questions.map((question, index) => {
    const answer = first[index];
    if (question.kind === "task") {
      const task = gradedTask(checks, question.id);
      if (!task || task.answer !== answer) return "";
      seals.set(question.id, task.seal);
      return task.answer;
    }
    return answer !== undefined && isAnswered(question, answer) ? answer : emptyAnswer(question);
  });
  return { answers, seals: Object.fromEntries(seals) };
}

export function summarizeAnswers(
  questions: readonly LevelQuestion[], first: readonly ExerciseAnswer[], checks: ReadonlyMap<string, "pending" | GradedTask>,
) {
  let correct = 0;
  let total = 0;
  const mistakes: number[] = [];
  questions.forEach((question, index) => {
    const task = question.kind === "task" ? gradedTask(checks, question.id) : undefined;
    const result = checkAnswer(question, first[index] ?? emptyAnswer(question), task);
    if (result === undefined) return;
    total++;
    if (result) correct++;
    else if (question.kind !== "task") mistakes.push(index);
  });
  return { correct, total, mistakes };
}

export function toggleOption(answer: readonly number[], index: number): number[] {
  if (answer.includes(index)) return answer.filter((option) => option !== index);
  return [...answer, index].sort((a, b) => a - b);
}

export function numberKeyAnswer(question: LevelQuestion, answer: ExerciseAnswer, key: string): ExerciseAnswer | undefined {
  if (!/^[1-6]$/.test(key)) return;
  const index = Number(key) - 1;
  if (question.kind === "multi" && index < question.options.length) {
    return toggleOption(Array.isArray(answer) ? answer : [], index);
  }
  if (isClosedQuestion(question) && index < 4 && index < question.options.length) return index;
}

export function moveOrderItem(answer: number[], position: number, offset: -1 | 1): number[] {
  const destination = position + offset;
  if (position < 0 || position >= answer.length || destination < 0 || destination >= answer.length) return answer;
  const next = [...answer];
  [next[position], next[destination]] = [next[destination], next[position]];
  return next;
}

export function isMatchOptionUsed(answer: readonly number[], left: number, right: number): boolean {
  return answer.some((selected, index) => selected === right && index !== left);
}

export function setMatchPair(question: LevelQuestion & { kind: "match" }, answer: number[], left: number, right: number): number[] {
  if (left < 0 || left >= question.left.length || right < -1 || right >= question.right.length ||
    (right >= 0 && isMatchOptionUsed(answer, left, right))) return answer;
  return question.left.map((_, index) => index === left ? right : answer[index] ?? -1);
}

export function looksLikeCode(question: Pick<LevelTask, "prompt" | "starter">): boolean {
  return /\b(sql|html|css|javascript|typescript|python|regex|code snippet)\b|(?:програмен код|напиши код|заявка към базата)/i.test(question.prompt) ||
    /^\s*(?:```|<\w|(?:SELECT|CREATE TABLE|def|const|let|function|import)\s)/im.test(question.starter ?? "");
}
