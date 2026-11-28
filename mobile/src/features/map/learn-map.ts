import { buildLearnView, type JobLevel, type LearnData } from '../learn/model';
import type { BestScore } from '../quiz/model';
import { scoreStars, type MapLesson, type Stop, type World } from './model';

export type LearnMapLesson = {
  id: string;
  title: string;
  number: number;
  state: Exclude<MapLesson['state'], 'soon'>;
  stars: number;
  perfect: boolean;
  read: boolean;
  prerequisiteTitle?: string;
};

export type LearnMilestone =
  | { kind: 'step'; state: 'locked' | 'done' }
  | { kind: 'interview'; state: 'locked' | 'ready' | 'passed' };

export type LearnWorld = {
  step: World['step'];
  chapter: { id: string; title: string; level: JobLevel; first: boolean };
  lessons: LearnMapLesson[];
  completed: number;
  milestone: LearnMilestone;
};

export function buildLearnMap(data: LearnData) {
  const view = buildLearnView(data);
  const best = new Map<string, BestScore>();
  for (const attempt of data.attempts) {
    const previous = best.get(attempt.lesson_id);
    if (!previous || (attempt.total > 0 &&
      (previous.total <= 0 || attempt.correct * previous.total > previous.correct * attempt.total))) {
      best.set(attempt.lesson_id, attempt);
    }
  }

  const passed = new Set(data.passedChapterIds);
  const worlds: LearnWorld[] = [];
  let previousTitle: string | undefined;
  let current: Stop | null = null;
  let currentWorld: LearnWorld | undefined;
  for (const chapter of view?.chapters ?? []) {
    const interviewState = passed.has(chapter.id) ? 'passed'
      : chapter.testOut || chapter.steps.every(step => step.done) ? 'ready' : 'locked';
    for (const [index, step] of chapter.steps.entries()) {
      const lessons = step.lessons.map((lesson, i): LearnMapLesson => {
        const state = lesson.id === view?.nextLesson?.id ? 'current'
          : lesson.status === 'available' ? 'open' : lesson.status;
        const prerequisiteTitle = lesson.status === 'locked' ? previousTitle : undefined;
        previousTitle = lesson.title;
        return { id: lesson.id, title: lesson.title, number: i + 1, state, prerequisiteTitle,
          stars: scoreStars(best.get(lesson.id)), perfect: lesson.perfect, read: lesson.read };
      });
      const world: LearnWorld = {
        step: { id: step.id, title: step.title, description: step.description, done: step.done, position: worlds.length + 1 },
        chapter: { id: chapter.id, title: chapter.title, level: chapter.level, first: index === 0 },
        lessons,
        completed: lessons.filter(lesson => lesson.state === 'done').length,
        milestone: index === chapter.steps.length - 1 ? { kind: 'interview', state: interviewState }
          : { kind: 'step', state: step.done ? 'done' : 'locked' },
      };
      worlds.push(world);
      const currentIndex = lessons.findIndex(lesson => lesson.state === 'current');
      if (currentIndex >= 0) {
        current = { stepId: step.id, index: currentIndex };
        currentWorld = world;
      }
    }
  }

  // When there is no next lesson, put the next interview in reach.
  const destination = currentWorld ?? worlds.find(world => world.milestone.state === 'ready') ?? worlds.at(-1);
  return {
    worlds, current,
    target: current ?? (destination ? { stepId: destination.step.id, index: destination.lessons.length } : null),
    chapterTitle: destination?.chapter.title ?? view?.chapters[0]?.title ?? '',
    progress: view?.progress ?? { done: 0, total: 0 },
  };
}
