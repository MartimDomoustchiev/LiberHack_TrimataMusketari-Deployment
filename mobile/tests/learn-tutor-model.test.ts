import { describe, expect, it } from 'vitest';
import {
  addTurn, buildTutorContext, canSend, endReplyEarly, MAX_TUTOR_MESSAGE_LENGTH, parseHistory, prepareMessage, readErrorText,
  removeTurn, setReplyText, settleTurn, shouldLoadHistory, TUTOR_HISTORY_LIMIT, type ChatMessage, type TurnWords,
} from '../src/features/learn/tutor/model';
import { strings } from '../src/features/learn/tutor/strings';
import { strings as quizStrings } from '../src/features/quiz/strings';

const LESSON = '0f8b3c2e-1111-4222-8333-444455556666';

describe('buildTutorContext (what the screen tells the tutor)', () => {
  it('reading is the lesson mode and says nothing about a question or Check', () => {
    const context = buildTutorContext(LESSON, { phase: 'reading' });
    expect(context).toEqual({ lessonId: LESSON, mode: 'lesson' });
    // the server refuses unknown fields and a lesson question would be wrong: the keys must be absent, not undefined
    expect(Object.keys(context)).toEqual(['lessonId', 'mode']);
  });

  it('keeps the section when one is known', () => {
    expect(buildTutorContext(LESSON, { phase: 'reading', sectionId: 'sec2' }))
      .toEqual({ lessonId: LESSON, mode: 'lesson', sectionId: 'sec2' });
  });

  it('an exercise question before Check is not marked as checked, so the tutor only hints', () => {
    const context = buildTutorContext(LESSON, { phase: 'exercise', questionId: 'q3', checked: false });
    expect(context).toEqual({ lessonId: LESSON, mode: 'exercise', questionId: 'q3', checked: false });
    expect(context.checked).toBe(false);
  });

  it('an exercise question after Check is marked as checked, so the tutor may explain the answer', () => {
    expect(buildTutorContext(LESSON, { phase: 'exercise', questionId: 'q3', checked: true }))
      .toEqual({ lessonId: LESSON, mode: 'exercise', questionId: 'q3', checked: true });
  });

  it('leaves out the question when there is none, and never puts a section on an exercise', () => {
    const context = buildTutorContext(LESSON, { phase: 'exercise', questionId: undefined, checked: false });
    expect(Object.keys(context).sort()).toEqual(['checked', 'lessonId', 'mode']);
    expect(Object.keys(buildTutorContext(LESSON, { phase: 'exercise', questionId: 'q1', checked: true })).sort())
      .toEqual(['checked', 'lessonId', 'mode', 'questionId']);
  });
});

describe('prepareMessage (the 500-character limit)', () => {
  it('accepts 499 and 500 characters and refuses 501', () => {
    expect(MAX_TUTOR_MESSAGE_LENGTH).toBe(500);
    expect(prepareMessage('a'.repeat(499))).toEqual({ ok: true, message: 'a'.repeat(499) });
    expect(prepareMessage('a'.repeat(500))).toEqual({ ok: true, message: 'a'.repeat(500) });
    expect(prepareMessage('a'.repeat(501))).toEqual({ ok: false, reason: 'tooLong' });
  });

  it('counts after trimming, like the server: 500 characters plus spaces is fine, 501 is not', () => {
    expect(prepareMessage(`  ${'a'.repeat(500)}\n `)).toEqual({ ok: true, message: 'a'.repeat(500) });
    expect(prepareMessage(`  ${'a'.repeat(501)}  `)).toEqual({ ok: false, reason: 'tooLong' });
  });

  it('refuses an empty question or one with only blanks', () => {
    for (const draft of ['', ' ', '\n\t  ']) expect(prepareMessage(draft)).toEqual({ ok: false, reason: 'empty' });
  });

  it('keeps the learner\'s own line breaks and Bulgarian text', () => {
    expect(prepareMessage('  Какво е flex?\nА grid?  ')).toEqual({ ok: true, message: 'Какво е flex?\nА grid?' });
  });
});

describe('canSend (the Send button)', () => {
  const idle = { sending: false, loadingHistory: false };

  it('is off for an empty question, while an answer is coming and while earlier messages load', () => {
    expect(canSend('Help', idle)).toBe(true);
    expect(canSend('', idle)).toBe(false);
    expect(canSend('   ', idle)).toBe(false);
    expect(canSend('Help', { ...idle, sending: true })).toBe(false);
    expect(canSend('Help', { ...idle, loadingHistory: true })).toBe(false);
  });

  it('is off for a question over the limit', () => {
    expect(canSend('a'.repeat(500), idle)).toBe(true);
    expect(canSend('a'.repeat(501), idle)).toBe(false);
  });
});

describe('parseHistory (earlier messages)', () => {
  const row = (n: number, role: 'user' | 'assistant' = n % 2 ? 'user' : 'assistant') =>
    ({ id: `m${n}`, message_role: role, message_content: `text ${n}` });

  it('turns rows (newest first, as the query orders them) into a chat, oldest first', () => {
    expect(parseHistory([row(3), row(2), row(1)])).toEqual([
      { id: 'm1', role: 'user', content: 'text 1' },
      { id: 'm2', role: 'assistant', content: 'text 2' },
      { id: 'm3', role: 'user', content: 'text 3' },
    ]);
  });

  it('keeps only the newest 20, still oldest first', () => {
    expect(TUTOR_HISTORY_LIMIT).toBe(20);
    const rows = Array.from({ length: 25 }, (_, i) => row(25 - i)); // m25 ... m1
    const chat = parseHistory(rows);
    expect(chat).toHaveLength(20);
    expect(chat[0].id).toBe('m6');
    expect(chat[19].id).toBe('m25');
    expect(parseHistory(rows.slice(5))).toHaveLength(20);
    expect(parseHistory(rows.slice(6))).toHaveLength(19);
  });

  it('drops malformed rows first and then counts, so bad rows never use up the 20', () => {
    const bad = [
      null, 'row', 7, [], {}, { ...row(1), id: '' }, { ...row(1), id: 4 }, { ...row(1), message_role: 'system' },
      { ...row(1), message_role: undefined }, { ...row(1), message_content: '' }, { ...row(1), message_content: '  \n' },
      { ...row(1), message_content: 42 }, { ...row(1), message_content: null },
    ];
    const good = Array.from({ length: 20 }, (_, i) => row(40 - i));
    const chat = parseHistory([...bad.slice(0, 6), ...good.slice(0, 10), ...bad.slice(6), ...good.slice(10)]);
    expect(chat.map(message => message.id)).toEqual(good.map(item => item.id).reverse());
  });

  it('answers an empty chat for anything that is not a list', () => {
    for (const value of [undefined, null, {}, 'rows', 5]) expect(parseHistory(value)).toEqual([]);
    expect(parseHistory([])).toEqual([]);
  });

  it('keeps the text exactly as saved', () => {
    expect(parseHistory([{ id: 'a', message_role: 'assistant', message_content: ' Първо.\n\nВторо. ' }])[0].content)
      .toBe(' Първо.\n\nВторо. ');
  });
});

describe('the conversation while an answer arrives', () => {
  const earlier: ChatMessage = { id: 'h1', role: 'assistant', content: 'Earlier' };
  const question: ChatMessage = { id: 'question-1', role: 'user', content: 'Why?' };
  const reply: ChatMessage = { id: 'reply-1', role: 'assistant', content: '' };

  it('adds the question and an empty answer, then grows the answer in place with the whole text so far', () => {
    let chat = addTurn([earlier], question, reply);
    expect(chat).toEqual([earlier, question, reply]);
    chat = setReplyText(chat, reply.id, 'Because');
    chat = setReplyText(chat, reply.id, 'Because of flow.');
    expect(chat).toEqual([earlier, question, { ...reply, content: 'Because of flow.' }]);
  });

  it('takes a refused question out again and leaves the rest alone', () => {
    expect(removeTurn(addTurn([earlier], question, reply), question.id, reply.id)).toEqual([earlier]);
  });

  it('an answer cut short keeps what arrived, marked as incomplete', () => {
    const chat = setReplyText(addTurn([earlier], question, reply), reply.id, 'Because');
    expect(endReplyEarly(chat, reply.id)).toEqual([earlier, question, { ...reply, content: 'Because', incomplete: true }]);
  });

  it('an answer cut short before any text is dropped, and the question stays', () => {
    expect(endReplyEarly(addTurn([earlier], question, reply), reply.id)).toEqual([earlier, question]);
  });

  it('does not change the list it was given', () => {
    const chat = addTurn([earlier], question, reply);
    const before = JSON.stringify(chat);
    setReplyText(chat, reply.id, 'x');
    endReplyEarly(chat, reply.id);
    removeTurn(chat, question.id, reply.id);
    expect(JSON.stringify(chat)).toBe(before);
  });
});

describe('shouldLoadHistory (opening the sheet)', () => {
  it('reads the earlier messages the first time, and again after a failed read, but only into an empty chat', () => {
    expect(shouldLoadHistory('idle', 0)).toBe(true);
    expect(shouldLoadHistory('failed', 0)).toBe(true);
    // a conversation has started meanwhile: its messages are saved on the server, so reading them again would show them twice
    expect(shouldLoadHistory('failed', 2)).toBe(false);
    expect(shouldLoadHistory('loading', 0)).toBe(false);
    expect(shouldLoadHistory('ready', 0)).toBe(false);
  });
});

describe('settleTurn (how a question and its answer end)', () => {
  const words: TurnWords = {
    tutor: 'AI tutor', interrupted: 'Interrupted.', signedOut: 'Signed out.', said: (who, text) => `${who}: ${text}`,
  };
  const earlier: ChatMessage = { id: 'h1', role: 'assistant', content: 'Earlier' };
  const question: ChatMessage = { id: 'question-1', role: 'user', content: 'Why?' };
  const reply: ChatMessage = { id: 'reply-1', role: 'assistant', content: '' };
  const turn = { questionId: question.id, replyId: reply.id, message: 'Why?' };
  /** The chat while the answer was arriving: `text` is what had come so far. */
  const arriving = (text: string) => setReplyText(addTurn([earlier], question, reply), reply.id, text);

  it('a complete answer stays as it is, and is announced once with the tutor\'s name', () => {
    const settled = settleTurn({ kind: 'ok', text: 'Because of flow.' }, turn, words);
    expect(settled.update(arriving('Because'))).toEqual([earlier, question, { ...reply, content: 'Because of flow.' }]);
    expect(settled.announce).toBe('AI tutor: Because of flow.');
    expect(settled.error).toBeUndefined();
    expect(settled.draft).toBeUndefined();
  });

  it('a dropped connection keeps what arrived, marks it incomplete and says it was interrupted', () => {
    const settled = settleTurn({ kind: 'interrupted', text: 'Because' }, turn, words);
    expect(settled.update(arriving('Because'))).toEqual([earlier, question, { ...reply, content: 'Because', incomplete: true }]);
    expect(settled.error).toBe('Interrupted.');
    expect(settled.announce).toBe('Interrupted.');
    // the server took the question, so it is not put back in the input
    expect(settled.draft).toBeUndefined();
  });

  it('a dropped connection before any text keeps the question and drops the empty answer', () => {
    const settled = settleTurn({ kind: 'interrupted', text: '' }, turn, words);
    expect(settled.update(arriving(''))).toEqual([earlier, question]);
    expect(settled.error).toBe('Interrupted.');
  });

  it('a closed sheet keeps what arrived, marked incomplete, with no error line', () => {
    const settled = settleTurn({ kind: 'aborted', text: 'Because' }, turn, words);
    expect(settled.update(arriving('Because'))).toEqual([earlier, question, { ...reply, content: 'Because', incomplete: true }]);
    expect(settled.error).toBeUndefined();
    expect(settled.announce).toBeUndefined();
    expect(settled.draft).toBeUndefined();
  });

  it('a refused question is taken back out and its text put back in the input, with the server\'s own words', () => {
    const settled = settleTurn({ kind: 'error', message: 'You have used today\'s AI limit.' }, turn, words);
    expect(settled.update(arriving(''))).toEqual([earlier]);
    expect(settled.draft).toBe('Why?');
    expect(settled.error).toBe('You have used today\'s AI limit.');
    expect(settled.announce).toBe('You have used today\'s AI limit.');
  });

  it('a signed-out session also takes the question back, with our own words', () => {
    const settled = settleTurn({ kind: 'unauthorized' }, turn, words);
    expect(settled.update(arriving(''))).toEqual([earlier]);
    expect(settled.draft).toBe('Why?');
    expect(settled.error).toBe('Signed out.');
  });
});

describe('readErrorText (the route\'s JSON errors)', () => {
  it('reads the server\'s own words', () => {
    expect(readErrorText({ error: 'You have used today\'s AI limit.' })).toBe('You have used today\'s AI limit.');
    expect(readErrorText({ error: '  Spaces  ' })).toBe('Spaces');
  });

  it('is null for anything else, so the app uses its own words', () => {
    for (const value of [null, undefined, 'error', [], {}, { error: '' }, { error: '  ' }, { error: 5 }, { message: 'x' }]) {
      expect(readErrorText(value)).toBeNull();
    }
  });
});

describe('strings', () => {
  it('has the same texts in Bulgarian and English', () => {
    expect(Object.keys(strings.bg).sort()).toEqual(Object.keys(strings.en).sort());
    for (const key of Object.keys(strings.en) as (keyof typeof strings.en)[]) {
      expect(typeof strings.bg[key], key).toBe(typeof strings.en[key]);
    }
  });

  it('shows the limit and the count in both languages', () => {
    expect(strings.en.count(12, 500)).toBe('12 of 500 characters');
    expect(strings.bg.count(12, 500)).toBe('12 от 500 знака');
    expect(strings.bg.tooLong).toContain('500');
    expect(strings.en.tooLong).toContain('500');
  });

  it('the note says AI can be wrong and names the exercise\'s own Check button', () => {
    expect(strings.en.note(quizStrings.en.check)).toContain(`“${quizStrings.en.check}”`);
    expect(strings.bg.note(quizStrings.bg.check)).toContain(`„${quizStrings.bg.check}“`);
    expect(strings.en.note('Check')).toMatch(/mistakes/);
    expect(strings.bg.note('Провери')).toMatch(/греши/);
  });

  it('has no emoji and no gendered "готов/а" wording', () => {
    const texts = [strings.bg, strings.en].flatMap(language => Object.values(language).map(value =>
      typeof value === 'function' ? (value as (...args: unknown[]) => string)('Check', 'text') : value));
    expect(texts.length).toBeGreaterThan(20);
    for (const text of texts) {
      expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(text).not.toMatch(/\p{L}\/\p{L}/u);
    }
  });
});
