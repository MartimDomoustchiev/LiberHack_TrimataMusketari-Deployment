import type { LearnData } from './model';

/** A saved attempt completes the step only when it was the last unplayed lesson. */
export function completionAfterAttempt(learn: LearnData | null | undefined, lessonId: string) {
  const unchanged = { stepComplete: false, interviewChapterId: null };
  if (!learn) return unchanged;
  const lesson = learn.lessons.find(row => row.id === lessonId);
  const step = learn.steps.find(row => row.id === lesson?.step_id);
  if (!step) return unchanged;

  const attempted = new Set(learn.attempts.map(row => row.lesson_id));
  const stepComplete = !attempted.has(lessonId)
    && learn.lessons.every(row => row.step_id !== step.id || row.id === lessonId || attempted.has(row.id));
  if (!stepComplete) return unchanged;

  const chapterId = step.chapter_id;
  if (!chapterId || learn.passedChapterIds.includes(chapterId)) return { stepComplete, interviewChapterId: null };
  const chapterSteps = learn.steps.filter(row => row.chapter_id === chapterId);
  const lastStep = chapterSteps.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)).at(-1);
  // The interview checks the stored completion of the other steps, including steps without lessons.
  const chapterComplete = lastStep?.id === step.id && chapterSteps.every(row => row.id === step.id || row.done);
  return { stepComplete, interviewChapterId: chapterComplete ? chapterId : null };
}
