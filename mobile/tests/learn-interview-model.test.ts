import { describe, expect, it } from 'vitest';
import {
  ANSWER_LIMIT, canFinish, canRetryStart, canSend, interviewProgress, isAwaitingAnswer, lessonHref, lessonTitle, limitAnswer,
  MAX_QUESTIONS, MIN_QUESTIONS, readInterviewReply, recoverAfterFailure, scoreFraction, scoreText, sessionMovedOn, type InterviewReply,
  type InterviewSession, type InterviewTurn,
} from '../src/features/learn/interview/model';
import { strings } from '../src/features/learn/interview/strings';

const SESSION_ID = '0f8b3c2e-1111-4222-8333-444455556666';
const LESSON_ID = '1a2b3c4d-1111-4222-8333-444455556666';

const interviewer = (content = 'Tell me about a project.'): InterviewTurn => ({ role: 'interviewer', content });
const candidate = (content = 'I built a form.'): InterviewTurn => ({ role: 'candidate', content });

/** A chat with `questions` questions asked, the last one answered or not. */
function chat(questions: number, lastAnswered: boolean): InterviewSession {
  const transcript: InterviewTurn[] = [];
  for (let i = 1; i <= questions; i++) {
    transcript.push(interviewer(`Question ${i}`));
    if (i < questions || lastAnswered) transcript.push(candidate(`Answer ${i}`));
  }
  return { id: SESSION_ID, transcript, questionCount: questions };
}

const open = (session: Record<string, unknown> = {}) => ({
  ok: true,
  session: { id: SESSION_ID, transcript: [interviewer(), candidate(), interviewer('And the next one?')], questionCount: 2, ...session },
});
const savedReply = (result: Record<string, unknown> = {}, saved: Record<string, unknown> = {}) => ({
  ok: true,
  saved: {
    result: {
      verdict: 'not_yet',
      scores: [{ skill: 'javascript', score: 62 }, { skill: 'react', score: 48.5 }],
      improvements: [{ lessonId: LESSON_ID, action: 'Practise closures with a small counter.' }],
      ...result,
    },
    retryAt: 1_800_000_000_000, retryHours: 7, ...saved,
  },
});

describe('readInterviewReply: an open interview', () => {
  it('reads the transcript turns and the question count the server holds', () => {
    expect(readInterviewReply(open())).toEqual({
      kind: 'session',
      session: {
        id: SESSION_ID, questionCount: 2,
        transcript: [
          { role: 'interviewer', content: 'Tell me about a project.' },
          { role: 'candidate', content: 'I built a form.' },
          { role: 'interviewer', content: 'And the next one?' },
        ],
      },
    });
  });

  it('keeps every message exactly as the server stored it', () => {
    const reply = readInterviewReply(open({ transcript: [interviewer('  Line one\n\nLine two  ')], questionCount: 1 }));
    expect(reply).toMatchObject({ session: { transcript: [{ content: '  Line one\n\nLine two  ' }] } });
  });

  it('is not an interview when the server did not say ok, or sent neither a chat nor a result', () => {
    expect(readInterviewReply(undefined)).toBeNull();
    expect(readInterviewReply({ ...open(), ok: false })).toBeNull();
    expect(readInterviewReply({ ok: true })).toBeNull();
    expect(readInterviewReply({ ok: true, session: null })).toBeNull();
    expect(readInterviewReply({ ok: true, session: [] })).toBeNull();
  });

  it('rejects a chat with any malformed turn instead of showing a shorter conversation', () => {
    const bad: unknown[] = [
      { role: 'system', content: 'x' }, { role: 'interviewer' }, { role: 'candidate', content: 5 },
      { role: 'interviewer', content: '' }, { role: 'interviewer', content: '   ' }, { content: 'no role' }, 'text', null, [],
    ];
    for (const turn of bad) {
      expect(readInterviewReply(open({ transcript: [interviewer(), turn], questionCount: 1 })), JSON.stringify(turn)).toBeNull();
    }
    expect(readInterviewReply(open({ transcript: 'Hello' }))).toBeNull();
    expect(readInterviewReply(open({ transcript: undefined }))).toBeNull();
  });

  it('rejects an empty chat, a missing id and a question count outside 1 to 12', () => {
    expect(readInterviewReply(open({ transcript: [] }))).toBeNull();
    expect(readInterviewReply(open({ id: '' }))).toBeNull();
    expect(readInterviewReply(open({ id: undefined }))).toBeNull();
    for (const questionCount of [0, -1, 13, 2.5, '3', null, undefined, Number.NaN]) {
      expect(readInterviewReply(open({ questionCount })), String(questionCount)).toBeNull();
    }
    for (const questionCount of [1, 8, 12]) expect(readInterviewReply(open({ questionCount }))).not.toBeNull();
  });

  it('accepts only the session that was asked about (ignoring letter case)', () => {
    expect(readInterviewReply(open(), SESSION_ID)).not.toBeNull();
    expect(readInterviewReply(open(), SESSION_ID.toUpperCase())).not.toBeNull();
    expect(readInterviewReply(open(), '99999999-1111-4222-8333-444455556666')).toBeNull();
    expect(readInterviewReply(open())).not.toBeNull();
  });
});

describe('readInterviewReply: a saved result', () => {
  it('reads a result that is not passed yet, with the hours to wait', () => {
    expect(readInterviewReply(savedReply())).toEqual({
      kind: 'saved',
      saved: {
        passed: false, retryHours: 7,
        scores: [{ skill: 'javascript', score: 62 }, { skill: 'react', score: 48.5 }],
        improvements: [{ lessonId: LESSON_ID, action: 'Practise closures with a small counter.' }],
      },
    });
  });

  it('reads a passed result: nothing to wait for, even if a retry time came along', () => {
    const passed = savedReply({ verdict: 'passed' }, { retryAt: null, retryHours: 0 });
    expect(readInterviewReply(passed)).toMatchObject({ kind: 'saved', saved: { passed: true, retryHours: 0 } });
    expect(readInterviewReply(savedReply({ verdict: 'passed' }, { retryHours: 5 }))).toMatchObject({ saved: { passed: true, retryHours: 0 } });
  });

  it('keeps zero hours for a cooldown that has just ended', () => {
    expect(readInterviewReply(savedReply({}, { retryHours: 0 }))).toMatchObject({ saved: { passed: false, retryHours: 0 } });
  });

  it('accepts a result without scores or lessons to improve (only the verdict)', () => {
    expect(readInterviewReply(savedReply({ scores: [], improvements: [] }))).toMatchObject({
      saved: { scores: [], improvements: [] },
    });
  });

  it('rejects an unknown verdict', () => {
    for (const verdict of ['pass', 'failed', 'PASSED', '', true, null, undefined]) {
      expect(readInterviewReply(savedReply({ verdict })), String(verdict)).toBeNull();
    }
  });

  it('rejects malformed scores, so a verdict is never shown with the wrong numbers', () => {
    const bad: unknown[] = [
      { skill: 'react', score: 101 }, { skill: 'react', score: -1 }, { skill: 'react', score: Number.NaN },
      { skill: 'react', score: Number.POSITIVE_INFINITY }, { skill: 'react', score: '80' }, { skill: 'react' },
      { skill: '', score: 80 }, { skill: '  ', score: 80 }, { skill: 5, score: 80 }, { score: 80 }, null, 'react', [],
    ];
    for (const score of bad) {
      const reply = savedReply({ scores: [{ skill: 'javascript', score: 70 }, score] });
      // JSON turns NaN and Infinity into null: both are refused the same way
      expect(readInterviewReply(JSON.parse(JSON.stringify(reply))), JSON.stringify(score)).toBeNull();
      expect(readInterviewReply(reply), String(score)).toBeNull();
    }
    expect(readInterviewReply(savedReply({ scores: 'react 80' }))).toBeNull();
    expect(readInterviewReply(savedReply({ scores: undefined }))).toBeNull();
  });

  it('accepts the scores at the edges, 0 and 100', () => {
    const reply = readInterviewReply(savedReply({ scores: [{ skill: 'a', score: 0 }, { skill: 'b', score: 100 }] }));
    expect(reply).toMatchObject({ saved: { scores: [{ score: 0 }, { score: 100 }] } });
  });

  it('rejects an improvement that names no lesson or no action', () => {
    const bad: unknown[] = [{ lessonId: LESSON_ID }, { action: 'Do it' }, { lessonId: '', action: 'Do it' },
      { lessonId: LESSON_ID, action: '  ' }, { lessonId: 5, action: 'Do it' }, null, 'Do it'];
    for (const improvement of bad) {
      expect(readInterviewReply(savedReply({ improvements: [improvement] })), JSON.stringify(improvement)).toBeNull();
    }
    expect(readInterviewReply(savedReply({ improvements: 'Do it' }))).toBeNull();
  });

  it('rejects missing or unusable retry hours and a missing result', () => {
    for (const retryHours of [undefined, null, -1, 1.5, '7', Number.NaN]) {
      expect(readInterviewReply(savedReply({}, { retryHours })), String(retryHours)).toBeNull();
    }
    expect(readInterviewReply({ ok: true, saved: {} })).toBeNull();
    expect(readInterviewReply({ ok: true, saved: null })).toBeNull();
    expect(readInterviewReply({ ok: true, saved: 'passed' })).toBeNull();
  });

  it('does not fall back to a chat when the result is unusable', () => {
    expect(readInterviewReply({ ...open(), saved: { result: {} } })).toBeNull();
  });
});

describe('the rules of the chat', () => {
  it('awaits an answer only while the last turn is the interviewer\'s question', () => {
    expect(isAwaitingAnswer(chat(3, false))).toBe(true);
    expect(isAwaitingAnswer(chat(3, true))).toBe(false);
    expect(isAwaitingAnswer({ id: 'x', transcript: [], questionCount: 1 })).toBe(false);
  });

  it('can finish only with at least 8 questions AND the last turn an answer (the server refuses otherwise)', () => {
    expect(canFinish(chat(7, true))).toBe(false);
    expect(canFinish(chat(8, true))).toBe(true);
    expect(canFinish(chat(9, true))).toBe(true);
    expect(canFinish(chat(12, true))).toBe(true);
    // an open question blocks finishing at any count, the maximum included
    expect(canFinish(chat(8, false))).toBe(false);
    expect(canFinish(chat(12, false))).toBe(false);
    expect(canFinish({ id: 'x', transcript: [], questionCount: 12 })).toBe(false);
  });

  it('is never both awaiting an answer and ready to finish', () => {
    for (let count = 1; count <= MAX_QUESTIONS; count++) {
      for (const answered of [true, false]) {
        const session = chat(count, answered);
        expect(isAwaitingAnswer(session) && canFinish(session)).toBe(false);
      }
    }
  });

  it('holds the website\'s limits (INTERVIEW_ANSWER_LIMIT, INTERVIEW_MIN_QUESTIONS, INTERVIEW_MAX_QUESTIONS in src/lib/coach/interview.ts)', () => {
    // the server refuses an answer over its limit and a finish under its minimum, so a copy that drifted would fail there
    expect([ANSWER_LIMIT, MIN_QUESTIONS, MAX_QUESTIONS]).toEqual([1500, 8, 12]);
  });
});

describe('the answer limit', () => {
  it('cuts typing at 1500 characters, not before', () => {
    expect(limitAnswer('a'.repeat(1499))).toHaveLength(1499);
    expect(limitAnswer('a'.repeat(1500))).toHaveLength(1500);
    expect(limitAnswer('a'.repeat(1501))).toHaveLength(1500);
    expect(limitAnswer('a'.repeat(5000))).toHaveLength(1500);
    expect(limitAnswer('')).toBe('');
  });

  it('never leaves half an emoji at the cut', () => {
    const emoji = '\u{1F600}'; // two UTF-16 units, like the server counts them
    expect(limitAnswer('a'.repeat(1499) + emoji)).toBe('a'.repeat(1499));
    expect(limitAnswer('a'.repeat(1498) + emoji)).toBe('a'.repeat(1498) + emoji);
    // the field's own maxLength may already have cut through the pair: the lone half is dropped
    expect(limitAnswer('a'.repeat(1499) + emoji[0])).toBe('a'.repeat(1499));
  });

  it('enables Send for a real answer up to 1500 characters, and not while waiting', () => {
    expect(canSend('a'.repeat(1499), false)).toBe(true);
    expect(canSend('a'.repeat(1500), false)).toBe(true);
    expect(canSend('a'.repeat(1501), false)).toBe(false);
    expect(canSend('a', true)).toBe(false);
  });

  it('keeps Send off for nothing or whitespace only', () => {
    for (const draft of ['', ' ', '   ', '\n', ' \n\t ']) expect(canSend(draft, false), JSON.stringify(draft)).toBe(false);
    expect(canSend('  a  ', false)).toBe(true);
  });

  it('counts the text as typed, like the server: spaces around it use up the limit', () => {
    expect(canSend('a' + ' '.repeat(1499), false)).toBe(true);
    expect(canSend('a' + ' '.repeat(1500), false)).toBe(false);
  });
});

describe('progress and scores', () => {
  it('fills the progress bar with the answers given out of 12, and completely once the interview is complete', () => {
    expect(interviewProgress(chat(1, false))).toBe(0);
    expect(interviewProgress(chat(4, false))).toBeCloseTo(3 / 12);
    expect(interviewProgress(chat(8, false))).toBeCloseTo(7 / 12);
    expect(interviewProgress(chat(12, false))).toBeCloseTo(11 / 12);
    expect(interviewProgress(chat(7, true))).toBeCloseTo(7 / 12);
    expect(interviewProgress(chat(9, true))).toBe(1);
    expect(interviewProgress(chat(12, true))).toBe(1);
  });

  it('draws a score bar between empty and full', () => {
    expect(scoreFraction(0)).toBe(0);
    expect(scoreFraction(48.5)).toBeCloseTo(0.485);
    expect(scoreFraction(100)).toBe(1);
    expect(scoreFraction(140)).toBe(1);
    expect(scoreFraction(-3)).toBe(0);
    expect(scoreFraction(Number.NaN)).toBe(0);
  });

  it('writes a score as a whole number out of 100', () => {
    expect(scoreText(62)).toBe('62');
    expect(scoreText(48.5)).toBe('49');
    expect(scoreText(99.4)).toBe('99');
    expect(scoreText(100)).toBe('100');
    expect(scoreText(140)).toBe('100');
    expect(scoreText(-2)).toBe('0');
  });
});

describe('after something went wrong', () => {
  const before = chat(3, false);

  it('says the chat moved on when the server holds another question count, transcript or session', () => {
    expect(sessionMovedOn(before, chat(3, false))).toBe(false);
    expect(sessionMovedOn(before, { ...chat(3, false), id: SESSION_ID.toUpperCase() })).toBe(false);
    expect(sessionMovedOn(before, chat(4, false))).toBe(true);
    expect(sessionMovedOn(before, chat(3, true))).toBe(true);
    expect(sessionMovedOn(before, { ...before, questionCount: 4 })).toBe(true);
    expect(sessionMovedOn(before, { ...before, id: 'another-session' })).toBe(true);
  });

  describe('recoverAfterFailure', () => {
    const failed = 'Couldn\'t reach OneForAll.';
    const moved = 'The interview has moved on.';
    const now = (session: InterviewSession) => ({ kind: 'session', session }) as const;
    const result: InterviewReply = { kind: 'saved', saved: { passed: true, scores: [], improvements: [], retryHours: 0 } };

    it('keeps the typed answer and the failure\'s message when the server cannot be asked either', () => {
      expect(recoverAfterFailure(before, null, failed, moved)).toEqual({ reply: null, clearDraft: false, error: failed });
    });

    it('keeps the typed answer and the failure\'s message when the chat is still where it was', () => {
      expect(recoverAfterFailure(before, now(chat(3, false)), failed, moved))
        .toEqual({ reply: now(chat(3, false)), clearDraft: false, error: failed });
    });

    it('drops the typed answer and says the chat moved on when the failed answer was saved after all', () => {
      expect(recoverAfterFailure(before, now(chat(4, false)), failed, moved))
        .toEqual({ reply: now(chat(4, false)), clearDraft: true, error: moved });
      expect(recoverAfterFailure(before, now(chat(3, true)), failed, moved))
        .toEqual({ reply: now(chat(3, true)), clearDraft: true, error: moved });
    });

    it('opens the result, without an error, when the interview turned out to be finished', () => {
      expect(recoverAfterFailure(before, result, failed, moved)).toEqual({ reply: result, clearDraft: false, error: null });
    });
  });

  it('offers Try again at the start only when asking again can help', () => {
    // no reason: the request never got an answer (a lost connection)
    expect(canRetryStart(undefined)).toBe(true);
    for (const temporary of ['ai_error', 'failed', 'changed', 'ai_busy', 'not_ready']) {
      expect(canRetryStart(temporary), temporary).toBe(true);
    }
    // the same answer would come back: locked, not yours, cooldown, passed, no material, limit used up, not set up, off
    for (const final of ['locked', 'not_owned', 'cooldown', 'passed', 'no_materials', 'quota', 'soon', 'unavailable', 'off', 'not_found']) {
      expect(canRetryStart(final), final).toBe(false);
    }
    // a reason nobody has classified yet hides the button instead of offering a useless one
    expect(canRetryStart('something_new')).toBe(false);
  });
});

describe('lessons to improve', () => {
  it('opens the lesson of the learning path, and encodes an id before it goes into a path', () => {
    expect(lessonHref(LESSON_ID)).toBe(`/learn/${LESSON_ID}`);
    expect(lessonHref('../x?y=1#z')).toBe('/learn/..%2Fx%3Fy%3D1%23z');
  });

  it('finds the lesson title by id (ignoring letter case) or gives null', () => {
    const lessons = [{ id: LESSON_ID, title: 'Closures' }, { id: 'other', title: 'Hooks' }];
    expect(lessonTitle(lessons, LESSON_ID)).toBe('Closures');
    expect(lessonTitle(lessons, LESSON_ID.toUpperCase())).toBe('Closures');
    expect(lessonTitle(lessons, 'missing')).toBeNull();
    expect(lessonTitle(undefined, LESSON_ID)).toBeNull();
  });
});

describe('interview strings', () => {
  const { bg, en } = strings;
  function keys(value: object, prefix = ''): string[] {
    return Object.entries(value).flatMap(([key, item]) =>
      item && typeof item === 'object' && !Array.isArray(item) ? keys(item, `${prefix}${key}.`) : [`${prefix}${key}`]);
  }

  it('has the same keys in Bulgarian and English, no emoji and no "готов/а" style endings', () => {
    expect(keys(bg).sort()).toEqual(keys(en).sort());
    const text = JSON.stringify([bg, en]);
    expect(text).not.toMatch(/[✓✔\u{1F300}-\u{1FAFF}]/u);
    expect(JSON.stringify(bg)).not.toMatch(/[а-я]\/[а-я]/i);
  });

  it('counts the question: a range until the minimum, "up to" after it, plain at the maximum', () => {
    expect(en.question(1, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Question 1 of 8 to 12');
    expect(en.question(7, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Question 7 of 8 to 12');
    expect(en.question(8, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Question 8 of up to 12');
    expect(en.question(11, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Question 11 of up to 12');
    expect(en.question(12, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Question 12 of 12');
    expect(bg.question(3, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Въпрос 3 от 8 до 12');
    expect(bg.question(8, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Въпрос 8 от най-много 12');
    expect(bg.question(12, MIN_QUESTIONS, MAX_QUESTIONS)).toBe('Въпрос 12 от 12');
  });

  it('shows the character count and the cooldown in both languages', () => {
    expect(en.counter(1500, ANSWER_LIMIT)).toBe('1500 of 1500 characters');
    expect(bg.counter(12, ANSWER_LIMIT)).toBe('12 от 1500 знака');
    expect(en.cooldown(7)).toBe('You can try again in 7 h.');
    expect(bg.cooldown(7)).toBe('Можеш да опиташ пак след 7 ч.');
  });

  it('names the lesson of an improvement only when it is known', () => {
    expect(en.improvement('Practise closures', 'Closures')).toBe('Practise closures. Lesson: Closures');
    expect(en.improvement('Practise closures', null)).toBe('Practise closures');
  });
});
