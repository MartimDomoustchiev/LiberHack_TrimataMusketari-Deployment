import type { QuizQuestion } from "@/lib/quiz";
import type { SkillKey } from "./skills";

export type Concept = { tag: string; label: string; skill: SkillKey };
export type LessonSection = { id: string; heading: string; body: string; speakable: string };
export type LessonSource = { openalexId: string; title: string; year: number | null; url: string };
/** The three closed kinds (choice, truefalse, fill): pick one option. The shape the quiz game shares. */
/**
 * `why` (lessons generated from 2026-11-28 on): one short sentence per option, in the same order as `options`, saying
 * why that option is right or wrong. Shown after a wrong answer. Older lessons don't have it.
 */
export type ExerciseQuestion = QuizQuestion & { id: string; concept: string; why?: string[] };

// ---------------------------------------------------------------------------------------------------------------------
// More kinds for v3 lessons, so an exercise is not only "pick A, B, C or D". The first four are graded by the server
// without AI; `task` is graded by Claude against its rubric, when the learner presses Check (never inside finishExercise).
// The correct answers travel with the lesson, as they always did, except `task.modelAnswer`, which a client only gets
// together with the grade. Shapes and limits: src/lib/learn/questions.ts.
// ---------------------------------------------------------------------------------------------------------------------
type QuestionBase = { id: string; concept: string; prompt: string; explain: string };
/** Choose all that apply. Answer: the chosen indexes, ascending. Right only when exactly the `correct` set is chosen. */
export type MultiQuestion = QuestionBase & { kind: "multi"; options: string[]; correct: number[] };
/** Put the items in order. `items` are in display order (already shuffled); `order` is the correct sequence as indexes into `items`. Answer: the learner's sequence, same shape as `order`. */
export type OrderQuestion = QuestionBase & { kind: "order"; items: string[]; order: number[] };
/** Pair up the items. `right` is in display order; `pairs[i]` is the index in `right` that belongs to `left[i]`. Answer: the learner's `pairs`. */
export type MatchQuestion = QuestionBase & { kind: "match"; left: string[]; right: string[]; pairs: number[] };
/** Type a short answer (a word, a number, a command). Right when it equals one of `accepted` after normalizeTyped(). */
export type TypedQuestion = QuestionBase & { kind: "typed"; accepted: string[]; hint?: string };
/** A real task (write a query, a function, a short email), at most one per lesson, graded against `rubric`. `modelAnswer` is never sent to a client before grading. */
export type TaskQuestion = QuestionBase & { kind: "task"; rubric: string[]; starter?: string; modelAnswer: string };
export type AnyExerciseQuestion = ExerciseQuestion | MultiQuestion | OrderQuestion | MatchQuestion | TypedQuestion | TaskQuestion;
/** What a learner answered, one per question: an option index (closed kinds), the chosen or ordered indexes (multi, order, match) or text (typed, task). Unanswered: -1, [] or "". */
export type ExerciseAnswer = number | number[] | string;
export type LessonContent = {
  sections: LessonSection[];
  sources: LessonSource[];
  concepts: Concept[];
  exercise: ExerciseQuestion[];
  /** The few things to remember, shown when the level ends. Lessons generated before 2026-11-28 don't have it. */
  recap?: string[];
};
/**
 * One scored answer. \`chosen\` is the option index of the closed kinds and -1 for every other kind, whose answer is in
 * \`response\` (indexes or text). \`score\` (0 to 1) is set for kinds that can be partly right (a graded task); \`correct\`
 * is then score >= 0.7. A task that could not be graded is not stored as a result at all (it counts as not graded).
 */
export type AttemptResult = { questionId: string; chosen: number; correct: boolean; concept: string; response?: number[] | string; score?: number };
export type VoicePosition = {
  mode: "lesson" | "exercise";
  sectionId: string;
  charIndex: number;
  questionId?: string;
};
