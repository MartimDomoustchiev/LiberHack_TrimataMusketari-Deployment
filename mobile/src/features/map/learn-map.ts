import type { Step } from '../../lib/data';
import { buildLearnView, type JobLevel, type LearnData, type LessonCounts } from '../learn/model';
import type { BestScore, QuizData } from '../quiz/model';
import { buildPath, scoreStars, type MapLesson, type Stop, type World } from './model';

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

export function buildHomeMap(learn: LearnData | null | undefined, steps: Step[], quiz: QuizData | null) {
  return learn ? buildLearnMap(learn) : buildPath(steps, quiz);
}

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
  const chapters: LearnMapChapter[] = [];
  let previousTitle: string | undefined;
  let current: Stop | null = null;
  let currentWorld: LearnWorld | undefined;
  for (const chapter of view?.chapters ?? []) {
    const everyStepDone = chapter.steps.every(step => step.done);
    const interviewState = passed.has(chapter.id) ? 'passed'
      : chapter.testOut || everyStepDone ? 'ready' : 'locked';
    const { id, title, level, progress } = chapter;
    const chapterWorlds: LearnWorld[] = [];
    chapters.push({ id, title, level, progress, interviewState,
      stepsDone: chapter.steps.length > 0 && everyStepDone, worlds: chapterWorlds });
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
      chapterWorlds.push(world);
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
    worlds, chapters, current,
    target: current ?? (destination ? { stepId: destination.step.id, index: destination.lessons.length } : null),
    chapterTitle: destination?.chapter.title ?? view?.chapters[0]?.title ?? '',
    progress: view?.progress ?? { done: 0, total: 0 },
  };
}

type LearnMapChapter = {
  id: string;
  title: string;
  level: JobLevel;
  progress: LessonCounts;
  interviewState: 'locked' | 'ready' | 'passed';
  stepsDone: boolean;
  worlds: LearnWorld[];
};

export type ChapterSummary = Pick<LearnMapChapter, 'id' | 'title' | 'level' | 'progress'> & {
  expanded: boolean;
  state: 'current' | 'passed' | 'complete' | 'available' | 'upcoming';
};

export const chapterAnchor = (id: string) => `chapter-${id}`;

export function getCurrentChapter(map: ReturnType<typeof buildLearnMap>) {
  const target = map.worlds.find(world => world.step.id === map.target?.stepId);
  if (map.current || target?.milestone.state === 'ready') return target?.chapter.id ?? null;
  return null;
}

export function foldLearnMap(map: ReturnType<typeof buildLearnMap>, expanded?: ReadonlySet<string>) {
  const currentChapterId = getCurrentChapter(map);
  const singleChapter = map.chapters.length === 1;
  const targetChapterId = map.worlds.find(world => world.step.id === map.target?.stepId)?.chapter.id;
  const currentIndex = map.chapters.findIndex(chapter => chapter.id === currentChapterId);
  const chapters = map.chapters.map(({ id, title, level, progress, interviewState, stepsDone }, index): ChapterSummary => {
    const isCurrent = id === currentChapterId;
    const state = interviewState === 'passed' ? 'passed' : isCurrent ? 'current'
      : stepsDone || (progress.total > 0 && progress.done === progress.total) ? 'complete'
      : interviewState === 'ready' || (currentIndex >= 0 && index < currentIndex) ? 'available' : 'upcoming';
    return { id, title, level, progress, state, expanded: singleChapter || (expanded?.has(id) ?? isCurrent) };
  });

  const entries: ({ kind: 'chapter'; chapter: ChapterSummary } | { kind: 'world'; world: LearnWorld; index: number })[] = [];
  const worlds: LearnWorld[] = [];
  const sticky: number[] = [];
  let childIndex = 0;
  for (const [index, chapter] of chapters.entries()) {
    if (!singleChapter) {
      entries.push({ kind: 'chapter', chapter });
      childIndex++;
    }
    if (chapter.expanded) {
      for (const world of map.chapters[index].worlds) {
        worlds.push(world);
        entries.push({ kind: 'world', world, index: world.step.position - 1 });
        sticky.push(childIndex);
        childIndex += 2;
      }
    }
  }
  return {
    chapters, entries, worlds, sticky,
    target: map.target,
    foldedTarget: targetChapterId && chapters.some(chapter => chapter.id === targetChapterId && !chapter.expanded)
      ? chapterAnchor(targetChapterId) : undefined,
  };
}
