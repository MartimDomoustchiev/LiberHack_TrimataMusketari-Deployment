import { describe, expect, it } from 'vitest';
import { endSpace, landingOffset, layoutTrail, stopLayout } from '../src/features/map/layout';
import { buildPath } from '../src/features/map/model';
import type { QuizData } from '../src/features/quiz/model';

const steps = [
  { id: 'portfolio', title: 'Portfolio', description: '', position: 2, done: false },
  { id: 'basics', title: 'Basics', description: '', position: 1, done: true },
  { id: 'interview', title: 'Interview', description: '', position: 3, done: false },
];
const quiz: QuizData = {
  lessons: [
    { id: 'first', step_id: 'portfolio', lesson_no: 1 },
    { id: 'second', step_id: 'portfolio', lesson_no: 2 },
    { id: 'translation', step_id: 'portfolio', lesson_no: 1 },
  ],
  attempts: [
    { lesson_id: 'first', correct: 4, total: 6, xp: 40, created_at: '' },
    { lesson_id: 'second', correct: 6, total: 6, xp: 60, created_at: '' },
    { lesson_id: 'translation', correct: 4, total: 5, xp: 40, created_at: '' },
  ],
  hearts: null,
};
const playedQuiz = {
  ...quiz,
  lessons: Array.from({ length: 6 }, (_, i) => ({ id: String(i), step_id: 'portfolio', lesson_no: i + 1 })),
  attempts: Array.from({ length: 6 }, (_, i) => ({
    lesson_id: String(i), correct: 5, total: 6, xp: 50, created_at: '',
  })),
};

async function digest(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

describe('v2 map compatibility', () => {
  it('keeps the serialized trail geometry and v2 paths from before lesson counts were configurable', async () => {
    const trails = [layoutTrail(390, 0, 128), layoutTrail(280, 1, 192, 2, 145), layoutTrail(768, 2, 128, 6, 250)];
    const paths = [buildPath(steps, quiz), buildPath(steps, null), buildPath(steps, playedQuiz)];
    // Hashes of the full serialized outputs captured against the original six-stop code.
    expect(await digest(trails)).toBe('3a4e0b55b43daac41267566b8babe21f520fd2203465c1ea53b06997e5853d3e');
    expect(await digest(paths)).toBe('4484428254b0e1deca91df67ef9f714e0848775a707c13b77541ba69f4e535f1');
    expect(layoutTrail(280, 1, 192, 2, 145, 6)).toEqual(trails[1]);
    expect(buildPath(steps, playedQuiz, 6)).toEqual(paths[2]);
  });
});

describe('variable lesson counts', () => {
  it.each([0, 1, 2, 3, 4, 5, 6])('uses separate tap targets and leaves scenery for %i lessons', count => {
    const viewport = 568;
    for (const width of [280, 390, 768]) {
      for (const row of [128, 192]) {
        const trail = layoutTrail(width, 1, row, -1, 0, count);
        expect(trail.points).toHaveLength(count + 1);
        expect(trail.segments).toHaveLength(count + 2);
        let previousBottom = 0;
        for (const [index, point] of trail.points.entries()) {
          // Check back-to-back targets even if both included their active bubble.
          const { center, hitWidth, size } = stopLayout(width, point.x, row, index === count, true);
          const top = point.y - center;
          expect(top).toBeGreaterThan(previousBottom);
          expect(hitWidth).toBeGreaterThanOrEqual(44);
          expect(point.x - hitWidth / 2).toBeGreaterThanOrEqual(0);
          expect(point.x + hitWidth / 2).toBeLessThanOrEqual(width);
          previousBottom = point.y + size / 2;
        }
        expect(trail.height).toBeGreaterThan(previousBottom);
        const last = trail.points[count];
        const content = trail.height + endSpace(count, row, viewport, count);
        const offset = landingOffset(last.y + 400, viewport, content + 400, 100, row);
        expect(last.y + 400 - offset).toBeCloseTo(viewport * 0.4);
      }
    }
  });

  it('opens space under the last lesson without moving earlier stops or losing the milestone', () => {
    const base = layoutTrail(320, 0, 128, -1, 0, 3);
    const expanded = layoutTrail(320, 0, 128, 2, 250, 3);
    expect(expanded.points.slice(0, 3)).toEqual(base.points.slice(0, 3));
    expect(expanded.points[3].y).toBe(base.points[3].y + 250);
    expect(expanded.height).toBe(base.height + 250);
  });

  it('uses the configured count as the destination index after the last v2 lesson', () => {
    const { worlds, current } = buildPath(steps, playedQuiz, 3);
    expect(worlds.map(world => world.lessons.length)).toEqual([3, 3, 3]);
    expect(worlds[1].completed).toBe(3);
    expect(current).toEqual({ stepId: 'portfolio', index: 3 });
  });
});
