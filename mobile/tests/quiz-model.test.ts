import { describe, expect, it } from 'vitest';
import {
  currentPosition, finalAnswers, finishedCount, heartsNow, isMissingTable, lessonProgress, minutesUntilNextHeart,
  playableQuestions, refusedHeartRow, readLessonResult, readStartedLesson, splitBlank, stepLessons, type QuizData,
} from '../src/features/quiz/model';
import { quizBg, quizEn } from '../../src/lib/i18n/quiz';
import { strings } from '../src/features/quiz/strings';

const steps = [
  { id: 's1', position: 1, done: true },
  { id: 's2', position: 2, done: false },
  { id: 's3', position: 3, done: false },
];
const attempt = (lesson_id: string, correct: number, total = 6) =>
  ({ lesson_id, correct, total, xp: correct * 5, created_at: '2026-11-28T10:00:00Z' });
const quiz: QuizData = {
  lessons: [
    { id: 'l1', step_id: 's1', lesson_no: 1 },
    { id: 'l1-en', step_id: 's1', lesson_no: 1 },
    { id: 'l2', step_id: 's1', lesson_no: 2 },
    { id: 'l3', step_id: 's2', lesson_no: 1 },
    { id: 'l4', step_id: 's3', lesson_no: 1 },
  ],
  attempts: [attempt('l1', 4), attempt('l1-en', 6), attempt('l2', 5), attempt('l4', 6), attempt('ghost', 6)],
  hearts: null,
};

describe('quiz lesson states (the rules startLesson enforces)', () => {
  it('finds the current step: the first one not done, or none when all are done', () => {
    expect(currentPosition(steps)).toBe(2);
    expect(currentPosition([...steps].reverse())).toBe(2);
    expect(currentPosition(steps.map(step => ({ ...step, done: true })))).toBe(Number.POSITIVE_INFINITY);
  });

  it('marks lessons done, perfect (in either language), open or locked', () => {
    expect(stepLessons(steps[0], steps, quiz)).toEqual(['perfect', 'done', 'open', 'locked', 'locked', 'locked']);
    expect(stepLessons(steps[1], steps, quiz)).toEqual(['open', 'locked', 'locked', 'locked', 'locked', 'locked']);
    // after the current step everything is locked, even with an old attempt
    expect(stepLessons(steps[2], steps, quiz)).toEqual(['locked', 'locked', 'locked', 'locked', 'locked', 'locked']);
    const all = steps.map(step => ({ ...step, done: true }));
    expect(stepLessons(all[2], all, quiz)).toEqual(['perfect', 'open', 'locked', 'locked', 'locked', 'locked']);
  });

  it('opens only lesson 1 when nothing was played yet, and counts finished lessons', () => {
    const empty: QuizData = { lessons: [], attempts: [], hearts: null };
    expect(stepLessons(steps[1], steps, empty)).toEqual(['open', 'locked', 'locked', 'locked', 'locked', 'locked']);
    expect(finishedCount(['perfect', 'done', 'open'])).toBe(2);
    expect(finishedCount(['locked', 'locked', 'locked'])).toBe(0);
    expect(lessonProgress(quiz).get('s1:1')).toEqual({ finished: true, perfect: true });
    expect(lessonProgress(quiz).has('ghost')).toBe(false);
  });

  it('requires the previous attempt even if historical data has gaps', () => {
    const partial = { ...quiz, attempts: [attempt('l2', 6)] };
    expect(stepLessons(steps[0], steps, partial)).toEqual(['open', 'locked', 'open', 'locked', 'locked', 'locked']);
  });

  it('treats missing quiz tables as "not set up yet"', () => {
    expect(isMissingTable({ code: 'PGRST205' })).toBe(true);
    expect(isMissingTable({ code: '42P01' })).toBe(true);
    expect(isMissingTable({ code: '42501' })).toBe(false);
    expect(isMissingTable(null)).toBe(false);
  });
});

describe('quiz hearts', () => {
  const now = new Date('2026-11-28T10:20:00Z');
  it('is full when the quiz is not set up or no heart was lost yet', () => {
    expect(heartsNow(null, now)).toBe(5);
    expect(heartsNow({ ...quiz, hearts: null }, now)).toBe(5);
    expect(minutesUntilNextHeart(null, now)).toBe(0);
  });
  it('uses the server wait when the local heart row is stale and preserves a matching refill timestamp', () => {
    const message = "You're out of hearts. The next one comes back in 7 min.";
    expect(strings.en.noHearts(7)).toBe(quizEn.noHearts(7));
    expect(strings.bg.noHearts(7)).toBe(quizBg.noHearts(7));
    const fallback = refusedHeartRow(message, strings.en.noHearts, null, now);
    const data = { ...quiz, hearts: fallback };
    expect(minutesUntilNextHeart(data, now)).toBe(7);
    expect(heartsNow(data, new Date(+now + 7 * 60_000))).toBe(1);
    const stored = { hearts: 0, updated_at: '2026-11-28T09:56:35Z' };
    expect(refusedHeartRow('Свършиха ти сърцата. Следващото се връща след 7 мин.',
      strings.bg.noHearts, stored, now)).toBe(stored);
    expect(refusedHeartRow('Finish the previous lesson.', strings.en.noHearts, null, now)).toBeNull();
  });
  it('refills from the stored row', () => {
    const row = { ...quiz, hearts: { hearts: 0, updated_at: '2026-11-28T10:00:00Z' } };
    expect(heartsNow(row, now)).toBe(0);
    expect(minutesUntilNextHeart(row, now)).toBe(10);
    expect(heartsNow(row, new Date('2026-11-28T11:00:00Z'))).toBe(2);
    const full = { ...quiz, hearts: { hearts: 5, updated_at: '2026-11-28T10:00:00Z' } };
    expect(minutesUntilNextHeart(full, now)).toBe(0);
  });
});

describe('quiz questions and bridge results', () => {
  it('splits a fill-in prompt around its blank', () => {
    expect(splitBlank('Шрифтът без серифи се нарича ___ шрифт.'))
      .toEqual(['Шрифтът без серифи се нарича ', ' шрифт.']);
    expect(splitBlank('A _____ grid')).toEqual(['A ', ' grid']);
    expect(splitBlank('No blank __ here')).toBeNull();
  });

  it('keeps only playable questions with a known kind', () => {
    const questions = playableQuestions([
      { kind: 'fill', prompt: 'No blank here', options: ['a', 'b', 'c'], answer: 0, explain: 'x' },
      { kind: 'odd', prompt: 'Which?', options: ['a', 'b', 'c'], answer: 1 },
      { kind: 'truefalse', prompt: 'True?', options: ['Вярно', 'Невярно'], answer: 0, explain: 'y' },
      { kind: 'choice', prompt: 'Broken', options: ['a'], answer: 3, explain: '' },
    ]);
    expect(questions.map(q => q.kind)).toEqual(['choice', 'choice', 'truefalse']);
    expect(questions[1].explain).toBe('');
  });

  it('sends one answer per question, -1 for those never answered', () => {
    expect(finalAnswers([2, 0, 1], 6)).toEqual([2, 0, 1, -1, -1, -1]);
    expect(finalAnswers([], 2)).toEqual([-1, -1]);
    const sparse: number[] = [];
    sparse[1] = 3;
    expect(finalAnswers(sparse, 3)).toEqual([-1, 3, -1]);
  });

  it('reads startLesson and finishLesson results and rejects anything unusable', () => {
    const question = { kind: 'choice', prompt: 'Which?', options: ['a', 'b', 'c'], answer: 1, explain: '' };
    expect(readStartedLesson({ ok: true, lessonId: 'x', lessonNo: 1, questions: [question], hearts: 4 }))
      .toEqual({ lessonId: 'x', questions: [question], hearts: 4 });
    expect(readStartedLesson({ lessonId: 'x', questions: [], hearts: 4 })).toBeNull();
    expect(readStartedLesson({ lessonId: 'x', questions: [question], hearts: 9 })).toBeNull();
    expect(readStartedLesson({ lessonId: 'x', questions: [question, null], hearts: 4 })).toBeNull();
    expect(readStartedLesson({ lessonId: 'x', questions: [{ ...question, options: ['a', {}, 'b'] }], hearts: 4 }))
      .toBeNull();
    expect(readStartedLesson({ lessonId: 'x', questions: [question], hearts: 0 })).toBeNull();
    expect(readLessonResult({ correct: 7, total: 6, xp: 40, perfect: true, hearts: 5 })).toBeNull();
    expect(readLessonResult({ correct: 5, total: 6, xp: 25, perfect: true, hearts: 4 })).toBeNull();
    expect(readStartedLesson({ lessonId: 'x', lessonNo: 2, questions: [question], hearts: 4 }, 1)).toBeNull();
    expect(readLessonResult({ correct: 1, total: 3, xp: 5, hearts: 4, perfect: false }, 6)).toBeNull();
    expect(readStartedLesson(undefined)).toBeNull();
    expect(readLessonResult({ ok: true, correct: 6, total: 6, xp: 40, perfect: true, hearts: 5 }))
      .toEqual({ correct: 6, total: 6, xp: 40, perfect: true, hearts: 5 });
    expect(readLessonResult({ correct: 4, total: 6, xp: 20, perfect: false, hearts: 3 })?.perfect).toBe(false);
    expect(readLessonResult({ correct: 4, total: 0, xp: 20, hearts: 3 })).toBeNull();
    expect(readLessonResult({ correct: '4', total: 6, xp: 20, hearts: 3 })).toBeNull();
  });
});

describe('quiz strings', () => {
  it('has the same text keys in both languages and correct heart plurals', () => {
    expect(Object.keys(strings.en).sort()).toEqual(Object.keys(strings.bg).sort());
    expect(strings.bg.hearts(1)).toBe('1 сърце');
    expect(strings.bg.hearts(0)).toBe('0 сърца');
    expect(strings.bg.hearts(5)).toBe('5 сърца');
    expect(strings.en.hearts(1)).toBe('1 heart');
    expect(strings.en.hearts(3)).toBe('3 hearts');
  });
});
