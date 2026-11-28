import { useEffect, useReducer, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { finishLesson, openLesson } from './api';
import { refusedHeartRow, type LessonResult, type QuizHeartsRow, type StartedLesson } from './model';
import { advanceTurn, firstTurn, remainingHearts } from './player';
import { strings } from './strings';

type Phase =
  | { name: 'loading' }
  | { name: 'failed'; message: string; heartRow: QuizHeartsRow | null }
  | { name: 'saveFailed'; message: string }
  | { name: 'playing' }
  | { name: 'saving' }
  | { name: 'done'; result: LessonResult; replay: boolean; heartRow: QuizHeartsRow; previousRow?: QuizHeartsRow | null };

export function useLesson(stepId: string, lessonNo: number) {
  const { session, data, language, refresh } = useApp();
  const userId = session?.user.id;
  const s = useFeatureStrings(strings);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [lesson, setLesson] = useState<StartedLesson | null>(null);
  const [turn, move] = useReducer(advanceTurn, firstTurn);
  const [initialHeartRow] = useState(() => data?.quiz?.hearts);
  const [retry, setRetry] = useState(0);
  const alive = useRef(false);
  const submitted = useRef(false);

  useEffect(() => {
    alive.current = true;
    let current = true;
    if (userId) {
      void openLesson(userId, stepId, lessonNo, language, s.unreadable).then(outcome => {
        if (!current) return;
        if (outcome.kind === 'ok') {
          setLesson(outcome.value);
          setPhase({ name: 'playing' });
        } else {
          const message = outcome.kind === 'error' ? outcome.message : s.unreadable;
          const heartRow = refusedHeartRow(message, s.noHearts, initialHeartRow);
          setPhase({ name: 'failed', message, heartRow });
        }
      });
    }
    return () => {
      current = false;
      alive.current = false;
    };
  }, [userId, stepId, lessonNo, language, s.unreadable, s.noHearts, initialHeartRow, retry]);

  function retryStart() {
    setPhase({ name: 'loading' });
    setRetry(value => value + 1);
  }

  const { index, selected, answers } = turn;
  const total = lesson?.questions.length ?? 0;
  const question = lesson?.questions[index] ?? null;
  const checked = answers.length > index;
  const hearts = lesson ? remainingHearts(lesson, answers) : 0;
  const correct = checked && selected === question?.answer;

  async function proceed() {
    if (!checked || !lesson || submitted.current) return;
    if (index < total - 1 && hearts > 0) {
      move({ type: 'continue', index });
      return;
    }
    submitted.current = true;
    setPhase({ name: 'saving' });
    // The server discounts a replay of this language-specific lesson ID.
    const replay = data?.quiz?.attempts.some(a => a.lesson_id === lesson.lessonId) ?? false;
    const outcome = await finishLesson(lesson.lessonId, answers, total, language, s.saveError);
    if (!alive.current) return;
    if (outcome.kind !== 'unauthorized') void refresh();
    if (outcome.kind === 'ok') {
      const result = outcome.value;
      setPhase({
        name: 'done', result, replay, previousRow: data?.quiz?.hearts,
        heartRow: { hearts: result.hearts, updated_at: new Date().toISOString() },
      });
    } else {
      // A timed-out finish may already have awarded XP and debited hearts. Only refresh reads here.
      setPhase({ name: 'saveFailed', message: outcome.kind === 'error' ? outcome.message : s.saveError });
    }
  }

  return {
    phase, question, index, total, selected, checked, correct, hearts,
    retryStart, proceed,
    choose: (option: number) => move({ type: 'choose', index, option }),
    check: () => move({ type: 'check', index }),
  };
}
