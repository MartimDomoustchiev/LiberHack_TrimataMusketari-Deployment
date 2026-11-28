import { describe, expect, it } from 'vitest';
import { homeGame } from '../src/features/home/model';
import type { LearnData } from '../src/features/learn/model';
import { leaguePreview, type LeagueStanding } from '../src/features/league/model';

const path: LearnData = {
  path: { id: 'path', dream: 'Designer' },
  chapters: [
    { id: 'intro', title: 'Introduction', sort_order: 1, job_level: 'intern', goal: '', test_out: true },
    { id: 'studio', title: 'Studio', sort_order: 2, job_level: 'junior', goal: '', test_out: false },
  ],
  steps: [
    { id: 'tools', chapter_id: 'intro', title: 'Tools', description: '', position: 1, done: false },
    { id: 'project', chapter_id: 'studio', title: 'Project', description: '', position: 2, done: false },
  ],
  lessons: [
    { id: 'draft', step_id: 'project', title: 'Make a draft', sort_order: 2 },
    { id: 'brief', step_id: 'project', title: 'Write a brief', sort_order: 1 },
    { id: 'color', step_id: 'tools', title: 'Color', sort_order: 1 },
  ],
  attempts: [],
  progress: [],
  passedChapterIds: ['intro'],
};

describe('the Home game card', () => {
  it('offers v3 creation when there is no path or the existing path has no chapters', () => {
    expect(homeGame(null)).toEqual({ kind: 'create' });
    expect(homeGame({ ...path, chapters: [] })).toEqual({ kind: 'create' });
  });

  it('continues to the same unlocked lesson as the map, with its chapter title', () => {
    expect(homeGame(path)).toMatchObject({
      kind: 'lesson', lesson: { id: 'brief', title: 'Write a brief', chapterTitle: 'Studio' },
    });
  });

  it('opens the map when there are no unfinished, available lessons', () => {
    const attempts = ['brief', 'draft'].map(lesson_id => ({ lesson_id, correct: 1, total: 1, xp: 0, created_at: '' }));
    expect(homeGame({ ...path, attempts })).toEqual({ kind: 'map' });
  });
});

describe('the Home league teaser', () => {
  it('shows the top three and finds the viewer anywhere in the returned standings', () => {
    const rows: LeagueStanding[] = [1, 2, 3, 4, 42].map(place => ({
      place, first_name: '', initials: '', xp: 0, is_me: place === 42,
    }));
    expect(leaguePreview(rows)).toEqual({ leaders: rows.slice(0, 3), place: 42 });
    expect(leaguePreview([])).toEqual({ leaders: [], place: undefined });
  });
});
