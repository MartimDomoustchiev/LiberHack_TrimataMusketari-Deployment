import { describe, expect, it } from 'vitest';
import { wrongAnswerFeedback } from '../src/features/learn/feedback';
import {
  buildLearnView, exerciseAnswers, paragraphs, readExercise, readFinishedExercise, readMentorNote, readOpenedLesson,
} from '../src/features/learn/model';

const LESSON_ID = '0f8b3c2e-1111-4222-8333-444455556666';

const question = (over: Record<string, unknown> = {}) => ({
  id: 'q1', concept: 'css', kind: 'choice', prompt: 'Which one?', options: ['a', 'b', 'c'], answer: 1, explain: 'Because.', ...over,
});
const opened = (lesson: Record<string, unknown> = {}, content: Record<string, unknown> = {}) => ({
  ok: true,
  lesson: {
    id: LESSON_ID, title: 'Flexbox', lang: 'en', concepts: [], stepId: 's1', stepTitle: 'Layout', chapterId: 'c1',
    chapterTitle: 'CSS', pathTitle: 'Frontend developer', nextLessonId: null, completed: false,
    content: {
      sections: [{ id: 'sec1', heading: 'Intro', body: 'One.\n\nTwo.', speakable: 'One. Two.' }],
      sources: [{ openalexId: 'W1', title: 'A paper', year: 2020, url: 'https://example.org/paper' }],
      concepts: [], exercise: [question()], ...content,
    },
    ...lesson,
  },
});

describe('readOpenedLesson (what openLesson answers)', () => {
  it('reads a lesson the player can show', () => {
    const lesson = readOpenedLesson(opened({ nextLessonId: 'next-id', completed: true }), LESSON_ID);
    expect(lesson).toMatchObject({
      id: LESSON_ID, title: 'Flexbox', stepTitle: 'Layout', chapterTitle: 'CSS', nextLessonId: 'next-id', completed: true,
      sections: [{ id: 'sec1', heading: 'Intro', body: 'One.\n\nTwo.', speakable: 'One. Two.' }],
      sources: [{ title: 'A paper', year: 2020, url: 'https://example.org/paper' }],
      questions: [{ id: 'q1', kind: 'choice', prompt: 'Which one?', options: ['a', 'b', 'c'], answer: 1, explain: 'Because.' }],
    });
  });

  it('keeps empty speech text and gives older sections without it an empty value', () => {
    const sections = [
      { id: 'old', heading: 'Intro', body: 'One.' },
      { id: 'empty', heading: '', body: 'Two.', speakable: '' },
    ];
    expect(readOpenedLesson(opened({}, { sections }))?.sections).toEqual([
      { ...sections[0], speakable: '' }, sections[1],
    ]);
  });

  it('keeps optional feedback and a recap in their original order', () => {
    const why = ['Not the requested value.', 'The requested value.', 'Too large.'];
    const recap = ['Check the units.', 'Compare the values.'];
    const lesson = readOpenedLesson(opened({}, { exercise: [question({ why })], recap }));
    expect(lesson?.questions[0].why).toEqual(why);
    expect(lesson?.recap).toEqual(recap);
    expect(readOpenedLesson(opened())?.recap).toBeUndefined();
  });

  it('ignores malformed recaps while keeping the lesson usable', () => {
    for (const recap of [null, 'Takeaway', [], ['One', ' '], ['One', 2], Array(6).fill('One'), ['x'.repeat(201)]]) {
      const lesson = readOpenedLesson(opened({}, { recap }));
      expect(lesson).not.toBeNull();
      expect(lesson?.recap).toBeUndefined();
    }
  });

  it('only accepts the lesson that was asked for (ignoring letter case), so a stale answer is never shown', () => {
    expect(readOpenedLesson(opened(), LESSON_ID.toUpperCase())).not.toBeNull();
    expect(readOpenedLesson(opened(), '0f8b3c2e-1111-4222-8333-000000000000')).toBeNull();
  });

  it('refuses anything that is not a lesson', () => {
    expect(readOpenedLesson(undefined)).toBeNull();
    expect(readOpenedLesson({ ok: true })).toBeNull();
    expect(readOpenedLesson(opened({ title: '' }))).toBeNull();
    expect(readOpenedLesson(opened({}, { sections: [] }))).toBeNull();
    expect(readOpenedLesson(opened({}, { sections: [{ id: 's', heading: 'x', body: '   ' }] }))).toBeNull();
    expect(readOpenedLesson(opened({}, { exercise: [] }))).toBeNull();
  });

  it('keeps only web addresses as sources and tolerates a missing year', () => {
    const lesson = readOpenedLesson(opened({}, {
      sources: [
        { title: 'ok', year: null, url: 'http://example.org/a' },
        { title: 'script', year: 2020, url: 'javascript:alert(1)' },
        { title: 'file', year: 2020, url: 'file:///etc/passwd' },
        { title: '', year: 2020, url: 'https://example.org/b' },
        { title: 'odd year', year: 'soon', url: 'https://example.org/c' },
      ],
    }));
    expect(lesson?.sources).toEqual([
      { title: 'ok', year: null, url: 'http://example.org/a' },
      { title: 'odd year', year: null, url: 'https://example.org/c' },
    ]);
  });
});

describe('readExercise (all or nothing, like the website\'s lesson schema)', () => {
  it('accepts the three question kinds, including a two-option choice the server allows', () => {
    const exercise = readExercise([
      question(),
      question({ kind: 'choice', options: ['a', 'b'], answer: 0 }),
      question({ kind: 'truefalse', options: ['True', 'False'], answer: 1 }),
      question({ kind: 'fill', prompt: 'A ___ is a box.', options: ['x', 'y', 'z'], answer: 2 }),
    ]);
    expect(exercise).toHaveLength(4);
    expect(exercise?.[3]).toMatchObject({ kind: 'fill', answer: 2 });
  });

  it('one unusable question makes the whole exercise unusable, because answers are scored by position', () => {
    const good = question();
    for (const bad of [
      question({ kind: 'essay' }), question({ prompt: ' ' }), question({ options: ['only'] }),
      question({ options: ['a', 'b', 'c', 'd', 'e'] }), question({ options: ['a', ''] }), question({ answer: 3 }),
      question({ answer: -1 }), question({ answer: 1.5 }), question({ kind: 'truefalse', answer: 0 }),
      question({ kind: 'fill', prompt: 'no blank here' }), 'not an object', null,
    ]) {
      expect(readExercise([good, bad]), JSON.stringify(bad)).toBeNull();
    }
    expect(readExercise([good, good])).toHaveLength(2);
  });

  it('keeps each question\'s server id, which the AI tutor needs to name the question', () => {
    const exercise = readExercise([question({ id: 'q-a' }), question({ id: 'x'.repeat(20) })]);
    expect(exercise?.map(({ id }) => id)).toEqual(['q-a', 'x'.repeat(20)]);
    expect(readOpenedLesson(opened({}, { exercise: [question({ id: 'abc' })] }))?.questions[0].id).toBe('abc');
  });

  it('ignores reasons unless there is one usable string for each option', () => {
    const oldQuestion = readExercise([question()]);
    expect(oldQuestion?.[0].why).toBeUndefined();
    for (const why of [['too short'], ['One', ' ', 'Three'], ['One', 2, 'Three'], ['One', 'Two', 'x'.repeat(301)]]) {
      expect(readExercise([question({ why }), question()])).toEqual([oldQuestion?.[0], oldQuestion?.[0]]);
    }
  });

  it('a question without a usable id makes the exercise unusable, like any other malformed question', () => {
    const good = question();
    const { id: _removed, ...withoutId } = good;
    for (const bad of [withoutId, question({ id: '' }), question({ id: 7 }), question({ id: null }), question({ id: 'x'.repeat(21) })]) {
      expect(readExercise([good, bad]), JSON.stringify(bad)).toBeNull();
    }
    expect(readOpenedLesson(opened({}, { exercise: [withoutId] }))).toBeNull();
  });

  it('refuses a missing, empty or oversized exercise', () => {
    expect(readExercise(undefined)).toBeNull();
    expect(readExercise([])).toBeNull();
    expect(readExercise(Array.from({ length: 13 }, () => question()))).toBeNull();
    expect(readExercise(Array.from({ length: 12 }, () => question()))).toHaveLength(12);
  });
});

describe('wrong-answer feedback', () => {
  const card = { id: 'sec1', heading: 'Въведение', body: '', speakable: '' };

  it('matches option reasons by index and uses the correct option reason only as a fallback', () => {
    const why = ['Not the requested value.', 'The requested value.', 'Too large.'];
    const [explained, fallback] = readExercise([question({ why }), question({ why, explain: ' ' })])!;
    expect(wrongAnswerFeedback(explained, 2, [])).toEqual({
      wrongReason: 'Too large.', rightReason: 'Because.', reminder: null,
    });
    expect(wrongAnswerFeedback(fallback, 0, [])).toEqual({
      wrongReason: 'Not the requested value.', rightReason: 'The requested value.', reminder: null,
    });
  });

  it('finds the relevant sentence on the teaching card in a lesson without option reasons', () => {
    const [withoutReasons] = readExercise([question({
      prompt: 'Кога контейнерът използва гъвкаво подреждане?',
      options: ['В таблица', 'При flexbox', 'В заглавие'],
      explain: 'Flexbox предлага гъвкаво подреждане.',
    })])!;
    const matchingSentence = 'При flexbox контейнерите използват гъвкаво подреждане на елементите по една ос.';
    const unrelated = { ...card, body: 'Приготви продуктите. Почисти дъската за рязане.' };
    const teaching = { ...card, id: 'sec2', body: `Темата е част от CSS. ${matchingSentence} Следва пример.` };
    const sections = [unrelated, teaching];
    expect(wrongAnswerFeedback(withoutReasons, 0, sections)).toEqual({
      wrongReason: undefined, rightReason: 'Flexbox предлага гъвкаво подреждане.', reminder: matchingSentence,
    });
    expect(wrongAnswerFeedback(withoutReasons, 0, [unrelated]).reminder).toBeNull();
  });
});

describe('readFinishedExercise (what finishExercise answers)', () => {
  const finished = { ok: true, attemptId: 'att-1', correct: 5, total: 6, xp: 25, results: [] };

  it('reads the score the server saved', () => {
    expect(readFinishedExercise(finished, 6)).toEqual({ attemptId: 'att-1', correct: 5, total: 6, xp: 25, perfect: false });
    expect(readFinishedExercise({ ...finished, correct: 6 }, 6)?.perfect).toBe(true);
    expect(readFinishedExercise({ ...finished, xp: 0 }, 6)?.xp).toBe(0);
  });

  it('refuses a score that does not belong to this exercise or does not add up', () => {
    expect(readFinishedExercise(finished, 7)).toBeNull();
    expect(readFinishedExercise({ ...finished, correct: 7 }, 6)).toBeNull();
    expect(readFinishedExercise({ ...finished, total: 0, correct: 0 }, 0)).toBeNull();
    expect(readFinishedExercise({ ...finished, attemptId: '' }, 6)).toBeNull();
    expect(readFinishedExercise({ ...finished, xp: -1 }, 6)).toBeNull();
    expect(readFinishedExercise({ ...finished, xp: 1.5 }, 6)).toBeNull();
    expect(readFinishedExercise({ ...finished, ok: false }, 6)).toBeNull();
    expect(readFinishedExercise(undefined, 6)).toBeNull();
  });
});

describe('readMentorNote (what reviewAttempt answers)', () => {
  const review = { summary: 'Good work.', strengths: ['Selectors'], weakConcepts: ['Specificity'], nextAction: 'Repeat the lesson.' };

  it('reads the note', () => {
    expect(readMentorNote({ ok: true, source: 'ai', review })).toEqual(review);
  });

  it('drops what is not text, caps the lists and needs a summary', () => {
    const note = readMentorNote({ ok: true, review: {
      summary: 'Fine.', strengths: ['a', 3, '', 'b', 'c', 'd', 'e', 'f'], weakConcepts: 'oops', nextAction: null,
    } });
    expect(note).toEqual({ summary: 'Fine.', strengths: ['a', 'b', 'c', 'd', 'e'], weakConcepts: [], nextAction: '' });
    expect(readMentorNote({ ok: true, review: { ...review, summary: ' ' } })).toBeNull();
    expect(readMentorNote({ ok: false, error: 'no' })).toBeNull();
    expect(readMentorNote({ ok: true })).toBeNull();
    expect(readMentorNote(undefined)).toBeNull();
  });
});

describe('small helpers', () => {
  it('sends one answer per question, -1 for the unanswered, in a payload the server accepts (at most 1024 characters)', () => {
    expect(exerciseAnswers([2, 0], 4)).toBe('[2,0,-1,-1]');
    expect(exerciseAnswers([], 3)).toBe('[-1,-1,-1]');
    expect(exerciseAnswers([1.5, -3, 9], 3)).toBe('[-1,-1,9]');
    expect(exerciseAnswers(Array.from({ length: 12 }, () => 3), 12).length).toBeLessThanOrEqual(1024);
  });

  it('splits lesson text at blank lines', () => {
    expect(paragraphs('One.\n\nTwo.\n  \n\nThree.')).toEqual(['One.', 'Two.', 'Three.']);
    expect(paragraphs('Just one line.')).toEqual(['Just one line.']);
    expect(paragraphs(' \n\n ')).toEqual([]);
  });
});

describe('buildLearnView', () => {
  const chapter = (id: string, sort_order: number, over = {}) => ({
    id, sort_order, job_level: 'junior' as const, title: `Chapter ${id}`, goal: '', test_out: false, ...over,
  });
  const step = (id: string, chapter_id: string | null, position: number) => ({
    id, chapter_id, position, title: `Step ${id}`, description: '', done: false,
  });
  const lesson = (id: string, step_id: string, sort_order: number) => ({ id, step_id, sort_order, title: `Lesson ${id}` });
  // the chapter view only needs lesson_id, correct and total of an attempt (like the website's), not the XP columns
  type ViewInput = Parameters<typeof buildLearnView>[0];
  const data = (over: Partial<ViewInput> = {}): ViewInput => ({
    chapters: [chapter('c1', 1), chapter('c2', 2)],
    steps: [step('s1', 'c1', 1), step('s2', 'c2', 2)],
    lessons: [lesson('l1', 's1', 1), lesson('l2', 's1', 2), lesson('l3', 's2', 1)],
    attempts: [], progress: [], passedChapterIds: [], ...over,
  });

  it('is null for a path without chapters: the quiz map stays', () => {
    expect(buildLearnView(data({ chapters: [] }))).toBeNull();
  });

  it('opens the first lesson, locks the rest and points Continue at the first', () => {
    const view = buildLearnView(data())!;
    const states = view.chapters.flatMap(c => c.steps.flatMap(s => s.lessons.map(l => [l.id, l.status])));
    expect(states).toEqual([['l1', 'available'], ['l2', 'locked'], ['l3', 'locked']]);
    expect(view.nextLesson).toMatchObject({ id: 'l1', stepTitle: 'Step s1', chapterTitle: 'Chapter c1' });
    expect(view.progress).toEqual({ done: 0, total: 3 });
  });

  it('a finished exercise (not just reading) unlocks the next lesson', () => {
    const read = buildLearnView(data({ progress: [{ lesson_id: 'l1', status: 'read' }] }))!;
    expect(read.chapters[0].steps[0].lessons.map(l => l.status)).toEqual(['available', 'locked']);
    const played = buildLearnView(data({ attempts: [{ lesson_id: 'l1', correct: 2, total: 3 }] }))!;
    expect(played.chapters[0].steps[0].lessons.map(l => [l.status, l.perfect])).toEqual([['done', false], ['available', false]]);
    expect(played.nextLesson?.id).toBe('l2');
    expect(played.chapters[0].progress).toEqual({ done: 1, total: 2 });
  });

  it('a test-out chapter is open from the start; passing its interview skips it for Continue but keeps it open', () => {
    const base = data({ chapters: [chapter('c1', 1), chapter('c2', 2, { test_out: true })] });
    expect(buildLearnView(base)!.chapters[1].steps[0].lessons[0].status).toBe('available');
    const passed = buildLearnView({ ...base, passedChapterIds: ['c2'] })!;
    expect(passed.chapters[1].skipped).toBe(true);
    expect(passed.chapters[0].skipped).toBe(false);
    expect(passed.nextLesson?.id).toBe('l1');
  });

  it('ignores lessons whose step has no chapter, and orders chapters and steps by position', () => {
    const view = buildLearnView(data({
      chapters: [chapter('c2', 2), chapter('c1', 1)],
      steps: [step('s2', 'c2', 2), step('s1', 'c1', 1), step('orphan', null, 3)],
      lessons: [lesson('l3', 's2', 1), lesson('l1', 's1', 1), lesson('lx', 'orphan', 1)],
    }))!;
    expect(view.chapters.map(c => c.id)).toEqual(['c1', 'c2']);
    expect(view.progress.total).toBe(2);
  });
});
