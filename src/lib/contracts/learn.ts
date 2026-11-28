import type { QuizQuestion } from "@/lib/quiz";
import type { SkillKey } from "./skills";

export type Concept = { tag: string; label: string; skill: SkillKey };
export type LessonSection = { id: string; heading: string; body: string; speakable: string };
export type LessonSource = { openalexId: string; title: string; year: number | null; url: string };
/**
 * `why` (lessons generated from 2026-11-28 on): one short sentence per option, in the same order as `options`, saying
 * why that option is right or wrong. Shown after a wrong answer. Older lessons don't have it.
 */
export type ExerciseQuestion = QuizQuestion & { id: string; concept: string; why?: string[] };
export type LessonContent = {
  sections: LessonSection[];
  sources: LessonSource[];
  concepts: Concept[];
  exercise: ExerciseQuestion[];
  /** The few things to remember, shown when the level ends. Lessons generated before 2026-11-28 don't have it. */
  recap?: string[];
};
export type AttemptResult = { questionId: string; chosen: number; correct: boolean; concept: string };
export type VoicePosition = {
  mode: "lesson" | "exercise";
  sectionId: string;
  charIndex: number;
  questionId?: string;
};
