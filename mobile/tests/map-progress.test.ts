import { describe, expect, it } from 'vitest';
import { buildPath, scoreStars } from '../src/features/map/model';
import { strings } from '../src/features/map/strings';
import { LESSONS_PER_STEP } from '../src/features/quiz/rules';
import type { QuizData } from '../src/features/quiz/model';

const steps = [
  { id: 'a', title: 'Basics', description: '', position: 1, done: true },
  { id: 'b', title: 'Portfolio', description: '', position: 2, done: false },
  { id: 'c', title: 'Interview', description: '', position: 3, done: false },
];
function attempt(lesson_id: string, correct = 4, total = 6) {
  return { lesson_id, correct, total, xp: 0, created_at: '' };
}
const lessons = Array.from({ length: 6 }, (_, i) => ({ id: `b${i + 1}`, step_id: 'b', lesson_no: i + 1 }));
const quiz: QuizData = { lessons, attempts: [attempt('b1'), attempt('b2')], hearts: null };

describe('map progression', () => {
  it('offers six ordered focuses in either language and makes one current stop in the first unfinished stage', () => {
    const { worlds, current } = buildPath([...steps].reverse(), quiz);
    expect(worlds.map(w => w.step.id)).toEqual(['a', 'b', 'c']);
    expect(current).toEqual({ stepId: 'b', index: 2 });
    expect(worlds[0].lessons[0].state).toBe('open');
    expect(worlds[1].lessons.map(l => l.state)).toEqual(['done', 'done', 'current', 'locked', 'locked', 'locked']);
    expect(worlds[1].completed).toBe(2);
    expect(worlds[2].lessons.every(l => l.state === 'locked')).toBe(true);
    expect(strings.bg.focuses).toHaveLength(LESSONS_PER_STEP);
    expect(strings.en.focuses).toHaveLength(LESSONS_PER_STEP);
    expect(strings.bg.focuses[5]).toBe('Тест на етапа');
  });

  it('uses the highest score across languages and replays, counts a lesson once and remembers re-locked work', () => {
    const { worlds } = buildPath(steps, {
      ...quiz, lessons: [...lessons, { id: 'en', step_id: 'b', lesson_no: 1 },
        { id: 'c1', step_id: 'c', lesson_no: 1 }],
      attempts: [attempt('b1', 4, 5), attempt('en', 5, 6), attempt('b1', 3, 6), attempt('c1', 6), attempt('missing')],
    });
    expect(worlds[1].lessons[0]).toMatchObject({ best: { correct: 5, total: 6 }, stars: 2 });
    expect(worlds[1].completed).toBe(1);
    expect(worlds[2].completed).toBe(1);
    expect(worlds[2].lessons[0].state).toBe('locked');
  });

  it('opens the fourth lesson for an old three-lesson stage and the milestone after the sixth attempt', () => {
    for (const count of [3, 4, 5, 6]) {
      const result = buildPath(steps, { ...quiz, attempts: lessons.slice(0, count).map(l => attempt(l.id)) });
      expect(result.current).toEqual({ stepId: 'b', index: count });
      expect(result.worlds[1].completed).toBe(count);
      expect(result.worlds[2].locked).toBe(true);
    }
  });

  it('handles empty, missing-table, fully marked and fully practised paths', () => {
    expect(buildPath([], null)).toEqual({ worlds: [], current: null });
    const soon = buildPath(steps, null);
    expect(soon.worlds.flatMap(w => w.lessons).every(l => l.state === 'soon')).toBe(true);
    expect(soon.current).toEqual({ stepId: 'b', index: 6 });
    const marked = [{ ...steps[1], done: true }];
    expect(buildPath(marked, quiz).current).toEqual({ stepId: 'b', index: 2 });
    expect(buildPath(marked, { ...quiz, attempts: lessons.map(l => attempt(l.id)) }).current).toBeNull();
  });

  it('awards stars for an attempt, with an inclusive 80% threshold and three for perfect', () => {
    expect(scoreStars()).toBe(0);
    expect([0, 79, 80, 99, 100].map(correct => scoreStars({ correct, total: 100 }))).toEqual([1, 1, 2, 2, 3]);
  });
});
