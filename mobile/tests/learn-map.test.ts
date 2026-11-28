import { describe, expect, it } from 'vitest';
import { completionAfterAttempt } from '../src/features/learn/lesson-completion';
import { buildLearnView, type LearnData } from '../src/features/learn/model';
import { buildLearnMap } from '../src/features/map/learn-map';

function attempt(lesson_id: string, correct: number, total: number) {
  return { lesson_id, correct, total, xp: 0, created_at: '' };
}

function path(): LearnData {
  return {
    path: { id: 'path', dream: 'Designer' },
    chapters: [
      { id: 'studio', title: 'Studio', sort_order: 2, job_level: 'junior', goal: '', test_out: true },
      { id: 'intro', title: 'Introduction', sort_order: 1, job_level: 'intern', goal: '', test_out: false },
    ],
    steps: [
      { id: 'project', chapter_id: 'studio', title: 'Project', description: '', position: 4, done: false },
      { id: 'practice', chapter_id: 'intro', title: 'Practice', description: '', position: 3, done: false },
      { id: 'tools', chapter_id: 'intro', title: 'Tools', description: '', position: 1, done: false },
      { id: 'empty', chapter_id: 'intro', title: 'Materials', description: '', position: 2, done: true },
    ],
    lessons: [
      { id: 'layouts', step_id: 'tools', title: 'Layouts', sort_order: 3 },
      { id: 'type', step_id: 'tools', title: 'Typography', sort_order: 2 },
      { id: 'colors', step_id: 'tools', title: 'Color', sort_order: 1 },
      { id: 'brief', step_id: 'practice', title: 'Write a brief', sort_order: 1 },
      { id: 'sketch', step_id: 'project', title: 'Sketch', sort_order: 1 },
      { id: 'review', step_id: 'project', title: 'Review', sort_order: 2 },
      { id: 'other-path', step_id: 'other-step', title: 'Other path', sort_order: 1 },
    ],
    attempts: [attempt('colors', 4, 5), attempt('colors', 7, 10), attempt('other-path', 1, 1)],
    progress: [{ lesson_id: 'type', status: 'read' }],
    passedChapterIds: [],
  };
}

describe('v3 map worlds', () => {
  it('groups ordered steps by chapter and maps every lesson status from the learn view', () => {
    const data = path();
    const map = buildLearnMap(data);
    const view = buildLearnView(data)!;
    expect(map.worlds.map(world => [world.step.id, world.chapter.title, world.chapter.level, world.chapter.first])).toEqual([
      ['tools', 'Introduction', 'intern', true],
      ['empty', 'Introduction', 'intern', false],
      ['practice', 'Introduction', 'intern', false],
      ['project', 'Studio', 'junior', true],
    ]);
    expect(map.worlds.map(world => world.lessons.map(l => l.id))).toEqual([
      ['colors', 'type', 'layouts'], [], ['brief'], ['sketch', 'review'],
    ]);
    const lessons = map.worlds.flatMap(world => world.lessons);
    expect(lessons.map(lesson => lesson.state)).toEqual(['done', 'current', 'locked', 'locked', 'open', 'open']);
    expect(lessons.filter(lesson => lesson.state === 'current').map(lesson => lesson.id)).toEqual([view.nextLesson?.id]);
    expect(lessons.find(lesson => lesson.id === 'type')).toMatchObject({ number: 2, read: true, stars: 0 });
    expect(lessons.find(lesson => lesson.id === 'brief')).toMatchObject({ prerequisiteTitle: 'Layouts' });
    expect(map.current).toEqual({ stepId: 'tools', index: 1 });
    expect(map.target).toEqual(map.current);
    expect(map.chapterTitle).toBe('Introduction');
    expect(map.progress).toEqual({ done: 1, total: 6 });
    expect(map.worlds.map(world => world.completed)).toEqual([1, 0, 0, 0]);
  });

  it('uses the best percentage instead of raw correct answers, XP or the latest attempt', () => {
    const data = path();
    data.attempts.push(
      { ...attempt('colors', 7, 10), xp: 250, created_at: '2026-01-01' },
      attempt('type', 2, 2), attempt('type', 19, 20),
      attempt('layouts', 0, 0), attempt('layouts', 7, 9),
    );
    expect(buildLearnMap(data).worlds[0].lessons.map(l => [l.stars, l.perfect]))
      .toEqual([[2, false], [3, true], [1, false]]);
  });

  it('shows step completion and gives chapter interviews locked, ready and passed medallions', () => {
    const data = path();
    expect(buildLearnMap(data).worlds.map(world => world.milestone)).toEqual([
      { kind: 'step', state: 'locked' },
      { kind: 'step', state: 'done' },
      { kind: 'interview', state: 'locked' },
      { kind: 'interview', state: 'ready' },
    ]);
    data.steps = data.steps.map(step => step.chapter_id === 'intro' ? { ...step, done: true } : step);
    expect(buildLearnMap(data).worlds[2].milestone).toEqual({ kind: 'interview', state: 'ready' });
    data.passedChapterIds = ['intro', 'studio'];
    const map = buildLearnMap(data);
    expect(map.worlds[2].milestone).toEqual({ kind: 'interview', state: 'passed' });
    expect(map.worlds[3].milestone).toEqual({ kind: 'interview', state: 'passed' });
    expect(map.worlds[3].lessons.map(lesson => lesson.state)).toEqual(['open', 'open']);
    expect(map.current).toEqual({ stepId: 'tools', index: 1 });
  });

  it('targets a ready interview when the remaining lessons are skipped and stays usable with an empty step', () => {
    const data = path();
    data.steps = data.steps.filter(step => step.id === 'empty' || step.id === 'project');
    data.passedChapterIds = ['studio'];
    const map = buildLearnMap(data);
    expect(map.current).toBeNull();
    expect(map.worlds[0].lessons).toEqual([]);
    expect(map.worlds[0].milestone).toEqual({ kind: 'interview', state: 'ready' });
    expect(map.target).toEqual({ stepId: 'empty', index: 0 });
    expect(map.chapterTitle).toBe('Introduction');
    expect(buildLearnMap({ ...data, steps: [] })).toMatchObject({
      worlds: [], current: null, target: null, progress: { done: 0, total: 0 },
    });
  });
});

describe('v3 result completion', () => {
  it('counts a newly attempted lesson once and needs every other lesson in its step', () => {
    const data = path();
    expect(completionAfterAttempt(data, 'type')).toEqual({ stepComplete: false, interviewChapterId: null });
    data.attempts.push(attempt('layouts', 0, 5));
    expect(completionAfterAttempt(data, 'type')).toEqual({ stepComplete: true, interviewChapterId: null });
    data.attempts.push(attempt('type', 1, 5));
    expect(completionAfterAttempt(data, 'type')).toEqual({ stepComplete: false, interviewChapterId: null });
    expect(completionAfterAttempt(data, 'other-path').stepComplete).toBe(false);
    expect(completionAfterAttempt(null, 'type').stepComplete).toBe(false);
  });

  it('prompts for the interview after the last step only when the earlier steps are done', () => {
    const data = path();
    expect(completionAfterAttempt(data, 'brief')).toEqual({ stepComplete: true, interviewChapterId: null });
    data.steps = data.steps.map(step => step.id === 'tools' ? { ...step, done: true } : step);
    expect(completionAfterAttempt(data, 'brief')).toEqual({ stepComplete: true, interviewChapterId: 'intro' });
    data.passedChapterIds = ['intro'];
    expect(completionAfterAttempt(data, 'brief')).toEqual({ stepComplete: true, interviewChapterId: null });
    data.passedChapterIds = [];
    data.steps = data.steps.map(step => step.id === 'empty' ? { ...step, done: false } : step);
    expect(completionAfterAttempt(data, 'brief')).toEqual({ stepComplete: true, interviewChapterId: null });
  });
});
