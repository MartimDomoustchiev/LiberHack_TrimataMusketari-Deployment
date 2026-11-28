import type { QuizQuestion } from "@/lib/quiz";
import type { SkillKey } from "./skills";

export type Concept = { tag: string; label: string; skill: SkillKey };
export type LessonSection = { id: string; heading: string; body: string; speakable: string };
export type LessonSource = { openalexId: string; title: string; year: number | null; url: string };
export type ExerciseQuestion = QuizQuestion & { id: string; concept: string };
export type LessonContent = {
  sections: LessonSection[];
  sources: LessonSource[];
  concepts: Concept[];
  exercise: ExerciseQuestion[];
};
export type AttemptResult = { questionId: string; chosen: number; correct: boolean; concept: string };
export type VoicePosition = {
  mode: "lesson" | "exercise";
  sectionId: string;
  charIndex: number;
  questionId?: string;
};
