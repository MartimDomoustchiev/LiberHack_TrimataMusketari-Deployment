import { describe, expect, it } from 'vitest';
import { advanceTurn, firstTurn, remainingHearts } from '../src/features/quiz/player';
import { finalAnswers, type StartedLesson } from '../src/features/quiz/model';

const question = { kind: 'choice' as const, prompt: 'Which?', options: ['a', 'b', 'c'], answer: 0, explain: '' };
const lesson: StartedLesson = { lessonId: 'l', hearts: 1, questions: [question, question, question] };

describe('lesson controls', () => {
  it('takes one heart for a checked mistake and sends unanswered slots when the last heart is spent', () => {
    const chosen = advanceTurn(firstTurn, { type: 'choose', index: 0, option: 2 });
    const checked = advanceTurn(chosen, { type: 'check', index: 0 });
    expect(advanceTurn(checked, { type: 'check', index: 0 })).toBe(checked);
    expect(advanceTurn(checked, { type: 'choose', index: 0, option: 0 })).toBe(checked);
    expect(remainingHearts(lesson, checked.answers)).toBe(0);
    expect(finalAnswers(checked.answers, lesson.questions.length)).toEqual([2, -1, -1]);
  });

  it('does not check an empty answer, advance twice, or apply a late choice to the next question', () => {
    expect(advanceTurn(firstTurn, { type: 'check', index: 0 })).toBe(firstTurn);
    expect(advanceTurn(firstTurn, { type: 'continue', index: 0 })).toBe(firstTurn);
    const chosen = advanceTurn(firstTurn, { type: 'choose', index: 0, option: 0 });
    const checked = advanceTurn(chosen, { type: 'check', index: 0 });
    const next = advanceTurn(checked, { type: 'continue', index: 0 });
    expect(next).toEqual({ index: 1, selected: null, answers: [0] });
    expect(advanceTurn(next, { type: 'continue', index: 0 })).toBe(next);
    expect(advanceTurn(next, { type: 'choose', index: 0, option: 1 })).toBe(next);
    expect(remainingHearts(lesson, next.answers)).toBe(1);
  });
});
