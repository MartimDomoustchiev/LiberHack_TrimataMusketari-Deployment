import type { AttemptResult, Concept, LessonContent, VoicePosition } from "@/lib/contracts";
import type { Lang } from "@/lib/i18n/dictionaries";

/**
 * Shared shapes between the parts of the v3 learning lane (ALE-3 to ALE-6): the lesson loader, the path page,
 * the player, the tutor and voice. Changing a shape here means changing every part that uses it.
 */

export type { AttemptResult, Concept, LessonContent, VoicePosition } from "@/lib/contracts";

/** One lesson as the player needs it. `content` always exists here (generated on first open, or the non-AI fallback). */
export type LessonView = {
  id: string;
  title: string;
  lang: Lang;
  concepts: Concept[];
  content: LessonContent;
  stepId: string;
  stepTitle: string;
  chapterId: string | null;
  chapterTitle: string | null;
  /** The path's dream or target job title. */
  pathTitle: string;
  /** The next lesson in path order, for the "Next lesson" button; null at the end of the path. */
  nextLessonId: string | null;
  /** True when the lesson already has a finished exercise attempt (a replay). */
  completed: boolean;
};

export type LessonErrorReason = "off" | "not_found" | "locked" | "not_ready" | "quota" | "ai_busy";

/** Returned by openLesson() in src/app/actions/learn-lesson.ts. */
export type OpenLessonResult = { ok: true; lesson: LessonView } | { ok: false; reason: LessonErrorReason; error: string };

/** Returned by finishExercise() in src/app/actions/learn-exercise.ts. `results` are scored on the server. */
export type FinishExerciseResult =
  | { ok: true; attemptId: string; correct: number; total: number; xp: number; results: AttemptResult[] }
  | { ok: false; error: string };

/** Returned by markLessonRead() in src/app/actions/learn-exercise.ts. */
export type MarkReadResult = { ok: true } | { ok: false; error: string };

/** What the player tells the tutor about where the learner is. */
export type TutorContext = {
  lessonId: string;
  mode: "lesson" | "exercise";
  sectionId?: string;
  questionId?: string;
  /** True once the learner pressed Check on the current question: only then may the tutor discuss the answer. */
  checked?: boolean;
};

/** The JSON body POSTed to /api/learn/tutor (the response is a plain-text stream). */
export type TutorRequest = TutorContext & { message: string };

/** What a voice command asks the player to do. Buttons trigger the same commands. */
export type VoiceCommand =
  | { type: "pause" }
  | { type: "continue" }
  | { type: "repeat" }
  | { type: "next" }
  | { type: "back" }
  | { type: "answer"; index: number }
  | { type: "truefalse"; value: boolean };

/** The text voice reads now: a lesson section or an exercise question (prompt + options). */
export type VoiceItem = { mode: "lesson" | "exercise"; id: string; text: string };

export type VoicePositionResult = { ok: true; position: VoicePosition | null } | { ok: false; error: string };
