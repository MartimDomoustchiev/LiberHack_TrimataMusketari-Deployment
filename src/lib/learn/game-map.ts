import { interviewEligibility } from "@/lib/coach/interview";
import type { AttemptRow, LearningPathView } from "./path-view";

export type MapLesson = {
  kind: "lesson";
  id: string;
  title: string;
  number: number;
  state: "done" | "current" | "available" | "locked";
  stars: number;
  read: boolean;
};

export type MapInterview = {
  kind: "interview";
  id: string;
  state: "passed" | "ready" | "locked";
};

export type MapStop = MapLesson | MapInterview;

function scoreStars(score: AttemptRow | undefined) {
  if (!score) return 0;
  if (score.total > 0 && score.correct === score.total) return 3;
  if (score.total > 0 && score.correct / score.total >= 0.8) return 2;
  return 1;
}

/** Add the phone map's stars and current stop to the existing lesson state. */
export function buildGameMap(view: LearningPathView, attempts: readonly AttemptRow[], passedChapterIds: ReadonlySet<string>) {
  const best = new Map<string, AttemptRow>();
  for (const attempt of attempts) {
    const previous = best.get(attempt.lesson_id);
    if (!previous || (attempt.total > 0 &&
      (previous.total <= 0 || attempt.correct * previous.total > previous.correct * attempt.total))) {
      best.set(attempt.lesson_id, attempt);
    }
  }

  const chapters = view.chapters.map((chapter) => {
    // The map reflects lesson prerequisites. The interview page handles active sessions and cooldowns.
    const eligibility = interviewEligibility({
      owned: true,
      stepsDone: chapter.steps.filter((step) => step.done).length,
      stepsTotal: chapter.steps.length,
      testOut: chapter.testOut,
      passed: passedChapterIds.has(chapter.id),
      lastFinishedAt: null,
      now: 0,
    });
    const interview: MapInterview = {
      kind: "interview",
      id: chapter.id,
      state: eligibility.kind === "passed" || eligibility.kind === "ready" ? eligibility.kind : "locked",
    };
    return {
      id: chapter.id,
      title: chapter.title,
      level: chapter.level,
      steps: chapter.steps.map((step) => ({
        id: step.id,
        title: step.title,
        lessons: step.lessons.map((lesson, index): MapLesson => ({
          kind: "lesson",
          id: lesson.id,
          title: lesson.title,
          number: index + 1,
          state: lesson.id === view.nextLesson?.id ? "current" : lesson.status,
          stars: scoreStars(best.get(lesson.id)),
          read: lesson.read,
        })),
      })),
      interview,
    };
  });

  const interview = chapters.find((chapter) => chapter.interview.state === "ready")?.interview ?? chapters.at(-1)?.interview;
  return {
    chapters,
    targetId: view.nextLesson ? `map-lesson-${view.nextLesson.id}` : interview && `map-interview-${interview.id}`,
  };
}

export type GameMap = ReturnType<typeof buildGameMap>;
