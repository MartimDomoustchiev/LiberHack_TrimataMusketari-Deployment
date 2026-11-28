import { useEffect, useReducer, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { advanceTurn, firstTurn } from '../quiz/player';
import { finishExercise, markLessonRead, openLesson, reviewAttempt } from './api';
import type { FinishedExercise, MentorNote, OpenedLesson } from './model';
import { strings } from './strings';

type Phase =
  | { name: 'loading' }
  | { name: 'failed'; message: string; reason?: string }
  | { name: 'reading' }
  | { name: 'exercise' }
  | { name: 'saving' }
  | { name: 'saveFailed'; message: string }
  | { name: 'done'; result: FinishedExercise; replay: boolean };

/** The mentor's note arrives after the result: waiting, ready, or not available (then nothing is shown). */
export type Mentor = { state: 'waiting' } | { state: 'ready'; note: MentorNote } | { state: 'none' };

/** One v3 lesson: open it (the server writes it the first time), read it, answer the exercise, see the result and the mentor. */
export function useLearnLesson(lessonId: string) {
  const { session, language, refresh } = useApp();
  const userId = session?.user.id;
  const s = useFeatureStrings(strings);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [lesson, setLesson] = useState<OpenedLesson | null>(null);
  const [mentor, setMentor] = useState<Mentor>({ state: 'none' });
  const [turn, move] = useReducer(advanceTurn, firstTurn);
  const [retry, setRetry] = useState(0);
  const alive = useRef(false);
  const submitted = useRef(false);
  const openedAt = useRef(0);

  useEffect(() => {
    alive.current = true;
    let current = true;
    if (userId) {
      void openLesson(userId, lessonId, language, s.unreadable).then(outcome => {
        if (!current) return;
        if (outcome.kind === 'ok') {
          openedAt.current = Date.now();
          setLesson(outcome.value);
          setPhase({ name: 'reading' });
        } else {
          setPhase({
            name: 'failed', message: outcome.kind === 'error' ? outcome.message : s.unreadable,
            reason: outcome.kind === 'error' ? outcome.reason : undefined,
          });
        }
      });
    }
    return () => {
      current = false;
      alive.current = false;
    };
  }, [userId, lessonId, language, s.unreadable, retry]);

  function retryOpen() {
    setPhase({ name: 'loading' });
    setRetry(value => value + 1);
  }

  function startExercise() {
    if (!lesson || phase.name !== 'reading') return;
    setPhase({ name: 'exercise' });
    // nothing waits for this: it records that the text was read, and for how long
    void markLessonRead(lesson.id, (Date.now() - openedAt.current) / 1000, language);
  }

  const { index, selected, answers } = turn;
  const total = lesson?.questions.length ?? 0;
  const question = phase.name === 'exercise' ? lesson?.questions[index] ?? null : null;
  const checked = answers.length > index;
  const correct = checked && selected === question?.answer;

  async function loadMentor(attemptId: string) {
    setMentor({ state: 'waiting' });
    const note = await reviewAttempt(attemptId, language);
    if (alive.current) setMentor(note ? { state: 'ready', note } : { state: 'none' });
  }

  async function proceed() {
    if (!checked || !lesson || phase.name !== 'exercise' || submitted.current) return;
    if (index < total - 1) {
      move({ type: 'continue', index });
      return;
    }
    submitted.current = true;
    setPhase({ name: 'saving' });
    const outcome = await finishExercise(lesson.id, answers, total, language, s.saveError);
    if (!alive.current) return;
    if (outcome.kind !== 'unauthorized') void refresh();
    if (outcome.kind === 'ok') {
      setPhase({ name: 'done', result: outcome.value, replay: lesson.completed });
      void loadMentor(outcome.value.attemptId);
    } else {
      // a timed-out finish may already have been saved: the learning path shows what was
      setPhase({ name: 'saveFailed', message: outcome.kind === 'error' ? outcome.message : s.saveError });
    }
  }

  return {
    phase, lesson, mentor, question, index, total, selected, checked, correct,
    retryOpen, startExercise, proceed,
    choose: (option: number) => move({ type: 'choose', index, option }),
    check: () => move({ type: 'check', index }),
  };
}
