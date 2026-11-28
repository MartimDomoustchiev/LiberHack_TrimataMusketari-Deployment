import { buildLearnView, type LearnData } from '../learn/model';

export function homeGame(path: LearnData | null) {
  const view = path && buildLearnView(path);
  if (!view) return { kind: 'create' } as const;
  if (view.nextLesson) return { kind: 'lesson', lesson: view.nextLesson } as const;
  return { kind: 'map' } as const;
}
