import { describe, expect, it } from 'vitest';
import type { LearnData } from '../src/features/learn/model';
import { layoutTrail } from '../src/features/map/layout';
import { buildHomeMap, buildLearnMap, foldLearnMap } from '../src/features/map/learn-map';
import { mountedLearnWorlds, worldsNearViewport } from '../src/features/map/world-window';

const chapterId = (chapter: number) => `chapter-${chapter}`;
const stepId = (chapter: number, step: number) => `step-${chapter}-${step}`;

function path(chapterCount: number, stepCount: number, stepsDone: number, extraLessonsOnSteps = 0): LearnData {
  const chapters: LearnData['chapters'] = Array.from({ length: chapterCount }, (_, chapter) => ({
    id: chapterId(chapter), title: `Chapter ${chapter + 1}`, sort_order: chapter,
    job_level: 'junior', goal: '', test_out: false,
  }));
  const steps = chapters.flatMap(({ id }, chapter) => Array.from({ length: stepCount }, (_, step) => {
    const position = chapter * stepCount + step;
    return { id: stepId(chapter, step), chapter_id: id, title: `Step ${step + 1}`, description: '', position,
      done: position < stepsDone };
  }));
  const lessons = steps.flatMap(step => Array.from({ length: step.position < extraLessonsOnSteps ? 6 : 1 }, (_, lesson) => ({
    id: `${step.id}-lesson-${lesson}`, step_id: step.id, title: `Lesson ${lesson + 1}`, sort_order: lesson,
  })));
  const complete = new Set(steps.filter(step => step.done).map(step => step.id));
  const attempts = lessons.filter(lesson => complete.has(lesson.step_id)).map(lesson => ({
    lesson_id: lesson.id, correct: 4, total: 5, xp: 0, created_at: '',
  }));
  return { path: { id: 'path', dream: 'Designer' }, chapters, steps, lessons, attempts, progress: [], passedChapterIds: [] };
}

describe('chapter folding', () => {
  it('opens the current chapter and returns a single summary row for each finished and upcoming chapter', () => {
    const data = path(4, 2, 5);
    data.passedChapterIds = [chapterId(0)];
    const folded = foldLearnMap(buildLearnMap(data));

    expect(folded.chapters.map(chapter => [chapter.state, chapter.expanded])).toEqual([
      ['passed', false], ['complete', false], ['current', true], ['upcoming', false],
    ]);
    expect(folded.chapters[2]).toEqual({
      id: chapterId(2), title: 'Chapter 3', level: 'junior', progress: { done: 1, total: 2 },
      state: 'current', expanded: true,
    });
    expect(folded.chapters[3].progress).toEqual({ done: 0, total: 2 });
    expect(folded.entries.map(entry => entry.kind)).toEqual(['chapter', 'chapter', 'chapter', 'world', 'world', 'chapter']);
    expect(folded.worlds.map(world => world.step.id)).toEqual([stepId(2, 0), stepId(2, 1)]);
    expect(folded.sticky).toEqual([3, 5]);
    expect(folded.target).toEqual({ stepId: stepId(2, 1), index: 0 });
    expect(folded.foldedTarget).toBeUndefined();
  });

  it('expands another chapter in place with the same stop geometry and original world indices', () => {
    const map = buildLearnMap(path(4, 2, 5));
    const before = foldLearnMap(map);
    const expanded = new Set([chapterId(0), chapterId(2)]);
    const after = foldLearnMap(map, expanded);
    const currentTrails = (plan: typeof before) => plan.entries.flatMap(entry => {
      if (entry.kind !== 'world' || entry.world.chapter.id !== chapterId(2)) return [];
      return [layoutTrail(390, entry.index, 128, 0, 190, entry.world.lessons.length)];
    });

    expect(after.worlds.map(world => world.step.id)).toEqual([stepId(0, 0), stepId(0, 1), stepId(2, 0), stepId(2, 1)]);
    expect(after.sticky).toEqual([1, 3, 7, 9]);
    expect(after.worlds.slice(2)).toEqual(before.worlds);
    expect(currentTrails(after)).toEqual(currentTrails(before));
    expect(currentTrails(after)).toEqual([4, 5].map(index => layoutTrail(390, index, 128, 0, 190, 1)));
    expect(after.target).toEqual(before.target);
    expect(after.foldedTarget).toBeUndefined();
    expect(foldLearnMap(map, new Set([chapterId(2)]))).toEqual(before);
  });

  it('keeps the current stop as the destination and uses its chapter row while folded', () => {
    const map = buildLearnMap(path(3, 2, 3));
    const folded = foldLearnMap(map, new Set([chapterId(2)]));
    expect(folded.chapters.map(chapter => chapter.expanded)).toEqual([false, false, true]);
    expect(folded.chapters[1].state).toBe('current');
    expect(folded.target).toEqual({ stepId: stepId(1, 1), index: 0 });
    expect(folded.foldedTarget).toBe('chapter-chapter-1');
    expect(folded.worlds.map(world => world.step.id)).toEqual([stepId(2, 0), stepId(2, 1)]);
    expect(foldLearnMap(map, new Set([chapterId(1), chapterId(2)])).foldedTarget).toBeUndefined();
  });

  it('keeps the original banners and trail order for a one-chapter path', () => {
    const map = buildLearnMap(path(1, 3, 1));
    const folded = foldLearnMap(map, new Set());
    expect(folded.chapters[0].expanded).toBe(true);
    expect(folded.entries.map(entry => entry.kind)).toEqual(['world', 'world', 'world']);
    expect(folded.worlds).toEqual(map.worlds);
    expect(folded.sticky).toEqual([0, 2, 4]);
    expect(folded.target).toEqual(map.target);
    expect(folded.foldedTarget).toBeUndefined();
    expect(mountedLearnWorlds(folded.worlds, folded.target?.stepId, undefined, [stepId(0, 2)])).toEqual(
      new Set(map.worlds.map(world => world.step.id)),
    );
  });

  it('folds every finished chapter when there is no current lesson or interview left', () => {
    const data = path(3, 2, 6);
    data.passedChapterIds = data.chapters.map(chapter => chapter.id);
    const map = buildLearnMap(data);
    const folded = foldLearnMap(map);
    expect(map.current).toBeNull();
    expect(folded.chapters.map(chapter => [chapter.state, chapter.expanded])).toEqual([
      ['passed', false], ['passed', false], ['passed', false],
    ]);
    expect(folded.worlds).toEqual([]);
    expect(folded.sticky).toEqual([]);
    expect(folded.target).toEqual({ stepId: stepId(2, 1), index: 1 });
    expect(folded.foldedTarget).toBe('chapter-chapter-2');
  });

  it('opens the chapter with the destination interview when the lessons are done', () => {
    const map = buildLearnMap(path(2, 2, 4));
    const folded = foldLearnMap(map);
    expect(map.current).toBeNull();
    expect(folded.target).toEqual({ stepId: stepId(0, 1), index: 1 });
    expect(folded.chapters.map(chapter => chapter.expanded)).toEqual([true, false]);
    expect(folded.foldedTarget).toBeUndefined();
  });
});

describe('world mounting window', () => {
  it('bounds full trails on a 12-chapter, 240-step, 300-lesson path, even with every chapter expanded', () => {
    const data = path(12, 20, 109, 12);
    const map = buildLearnMap(data);
    expect(map.worlds).toHaveLength(240);
    expect(map.progress.total).toBe(300);
    const folded = foldLearnMap(map);
    expect(folded.chapters.filter(chapter => chapter.expanded).map(chapter => chapter.id)).toEqual([chapterId(5)]);
    expect(folded.worlds).toHaveLength(20);
    const target = folded.target?.stepId;
    expect(target).toBe(stepId(5, 9));
    expect([...mountedLearnWorlds(folded.worlds, target, undefined, undefined)]).toEqual([
      stepId(5, 9), stepId(5, 8), stepId(5, 10),
    ]);

    const open = foldLearnMap(map, new Set(data.chapters.map(chapter => chapter.id)));
    const offsets = new Map(open.worlds.map(({ step }, i) => [step.id, { y: i * 320, bottom: i * 320 + 260 }]));
    const near = worldsNearViewport(open.worlds, offsets, 0, 3000);
    expect(near).toHaveLength(8);
    const selected = stepId(11, 19);
    const mounted = mountedLearnWorlds(open.worlds, target, selected, near);
    expect(mounted.size).toBe(8);
    expect([...mounted]).toEqual([target, selected, ...near.slice(0, 6)]);
    expect([...mountedLearnWorlds(folded.worlds, target, selected, near)]).toEqual([target]);
  });

  it('loads worlds near the viewport and releases trails that are far away', () => {
    const { worlds, target } = foldLearnMap(buildLearnMap(path(1, 20, 0)));
    const offsets = new Map(worlds.map(({ step }, i) => [step.id, { y: i * 420, bottom: i * 420 + 330 }]));
    const mountAt = (y: number) => mountedLearnWorlds(worlds, target?.stepId, undefined,
      worldsNearViewport(worlds, offsets, y, 500));
    expect(mountAt(0)).toEqual(new Set([stepId(0, 0), stepId(0, 1), stepId(0, 2)]));
    expect(mountAt(4200)).toEqual(new Set([stepId(0, 0), stepId(0, 9), stepId(0, 10), stepId(0, 11), stepId(0, 12)]));
    expect(mountAt(10_000)).toEqual(new Set([stepId(0, 0)]));
  });

  it('keeps the nearest worlds when more than the bound are in reach', () => {
    const { worlds } = foldLearnMap(buildLearnMap(path(1, 20, 0)));
    // twelve short worlds all inside the window, the viewport centre in world 5: the eight nearest to it stay
    const offsets = new Map(worlds.map(({ step }, i) => [step.id, { y: i * 60, bottom: i * 60 + 50 }]));
    const near = worldsNearViewport(worlds, offsets, 300 - 250, 500);
    expect(near).toHaveLength(8);
    const indices = near.map((id) => worlds.findIndex(({ step }) => step.id === id)).sort((a, b) => a - b);
    expect(indices).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    // the first one in the list is the closest to the viewport centre
    expect(worlds.findIndex(({ step }) => step.id === near[0])).toBe(5);
  });
});

it('uses the v3 path when the learner also has v2 quiz data', () => {
  const learn = path(2, 2, 1);
  const steps = [{ id: 'legacy', title: 'Basics', description: '', position: 1, done: true }];
  const quiz = { lessons: [{ id: 'quiz', step_id: 'legacy', lesson_no: 1 }], attempts: [], hearts: null };
  expect(buildHomeMap(learn, steps, quiz)).toEqual(buildLearnMap(learn));
});

it('keeps the home map’s v2 output byte-for-byte without a v3 path', async () => {
  const steps = [
    { id: 'b', title: 'Portfolio', description: '', position: 2, done: false },
    { id: 'a', title: 'Basics', description: '', position: 1, done: true },
  ];
  const quiz = {
    lessons: [{ id: 'b1', step_id: 'b', lesson_no: 1 }],
    attempts: [{ lesson_id: 'b1', correct: 4, total: 5, xp: 40, created_at: '' }],
    hearts: null,
  };
  const v2 = JSON.stringify([buildHomeMap(null, steps, quiz), buildHomeMap(undefined, steps, null), buildHomeMap(null, [], null)]);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v2));
  const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  // Captured from buildPath before chapter folding was added.
  expect(hex).toBe('eb5b22a3d9c25a3f3e5157f9375a0fe20b9bb9b2fa0a3846cd454d11a3f00aae');
});
