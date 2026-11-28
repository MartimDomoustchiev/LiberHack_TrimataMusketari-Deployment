import type { Step } from '../../lib/data';
import { currentPosition, lessonProgress, progressKey, stepLessons, type BestScore, type QuizData } from '../quiz/model';
import { LESSONS_PER_STEP } from '../quiz/rules';

export type MapLesson = {
  number: number;
  state: 'current' | 'open' | 'done' | 'locked' | 'soon';
  best?: BestScore;
  stars: number;
};
export type World = {
  step: Step;
  lessons: MapLesson[];
  completed: number;
  locked: boolean;
};
export type Stop = { stepId: string; index: number }; // Zero-based. The last stop is the milestone.

export function milestoneIcon(title: string) {
  if (/портфолио|проект|portfolio|project|лого|logo/i.test(title)) return 'briefcase';
  if (/интервю|връзка|interview|feedback|mentor|ментор/i.test(title)) return 'people';
  if (/основ|научи|курс|learn|basic|study|course/i.test(title)) return 'book';
  if (/стаж|кандидат|работа|intern|apply|application|job/i.test(title)) return 'flag';
  return 'ribbon';
}

export function scoreStars(score?: BestScore) {
  if (!score) return 0;
  if (score.total > 0 && score.correct === score.total) return 3;
  if (score.total > 0 && score.correct / score.total >= 0.8) return 2;
  return 1;
}

export function buildPath(steps: Step[], quiz: QuizData | null, count = LESSONS_PER_STEP) {
  const ordered = [...steps].sort((a, b) => a.position - b.position);
  const position = currentPosition(ordered);
  const progress = quiz && lessonProgress(quiz);
  const worlds: World[] = ordered.map(step => {
    const states = quiz && progress ? stepLessons(step, ordered, quiz, progress) : null;
    const lessons = Array.from({ length: count }, (_, index): MapLesson => {
      const number = index + 1;
      const best = progress?.get(progressKey(step.id, number));
      const state = states?.[index] ?? 'soon';
      return { number, state: state === 'perfect' ? 'done' : state, best, stars: scoreStars(best) };
    });
    return { step, lessons, completed: lessons.filter(lesson => lesson.best).length, locked: step.position > position };
  });

  // A manually completed stage can have unplayed lessons. Keep those available for practice,
  // and direct the learner to their active stage (or to its milestone once every lesson is played).
  const active = worlds.find(world => !world.step.done);
  const target = active ?? worlds.find(world => world.lessons.some(lesson => lesson.state === 'open'));
  let current: Stop | null = null;
  if (target) {
    const lesson = target.lessons.find(lesson => lesson.state === 'open');
    if (lesson) lesson.state = 'current';
    current = { stepId: target.step.id, index: lesson ? lesson.number - 1 : target.lessons.length };
  }
  return { worlds, current };
}
