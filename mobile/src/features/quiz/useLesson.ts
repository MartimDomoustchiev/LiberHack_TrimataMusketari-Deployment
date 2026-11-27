import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { finishLesson, startLesson } from './api';
import type { LessonResult, StartedLesson } from './model';
import { strings } from './strings';

export type Phase =
  | { name: 'loading' }
  | { name: 'failed'; message: string }
  | { name: 'playing' }
  | { name: 'saving'; outOfHearts: boolean }
  | { name: 'saveFailed'; message: string; outOfHearts: boolean }
  | { name: 'done'; result: LessonResult; outOfHearts: boolean };

/**
 * One lesson from start to finish: startLesson (the AI writes it the first time), one question at a time
 * with a local heart taken per mistake, then finishLesson, whose score, XP and hearts are what the
 * results show. Running out of hearts ends the lesson early; unanswered questions are sent as -1.
 */
export function useLesson(stepId: string, lessonNo: number) {
  const { language, refresh } = useApp();
  const s = useFeatureStrings(strings);
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });
  const [lesson, setLesson] = useState<StartedLesson | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [hearts, setHearts] = useState(0);
  const alive = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const start = useCallback(async () => {
    setPhase({ name: 'loading' });
    const outcome = await startLesson(stepId, lessonNo, language, s.unreadable);
    if (!alive.current) return;
    if (outcome.kind !== 'ok') {
      setPhase({ name: 'failed', message: outcome.kind === 'error' ? outcome.message : s.unreadable });
      return;
    }
    setLesson(outcome.value);
    setHearts(outcome.value.hearts);
    setIndex(0);
    setSelected(null);
    setChecked(false);
    setAnswers([]);
    setPhase({ name: 'playing' });
  }, [stepId, lessonNo, language, s.unreadable]);

  useEffect(() => {
    void start();
  }, [start]);

  async function save(chosen: number[], outOfHearts: boolean) {
    if (!lesson || busy.current) return;
    busy.current = true;
    setPhase({ name: 'saving', outOfHearts });
    const outcome = await finishLesson(lesson.lessonId, chosen, lesson.questions.length, language, s.saveError);
    busy.current = false;
    if (!alive.current) return;
    if (outcome.kind === 'ok') {
      setPhase({ name: 'done', result: outcome.value, outOfHearts });
      // XP, streak, hearts and the map's lesson marks come from the database again
      void refresh();
    } else {
      const message = outcome.kind === 'error' ? outcome.message : s.saveError;
      setPhase({ name: 'saveFailed', outOfHearts, message });
    }
  }

  const question = lesson?.questions[index] ?? null;
  const total = lesson?.questions.length ?? 0;
  const correct = checked && question !== null && selected === question.answer;

  function choose(option: number) {
    if (!checked && phase.name === 'playing') setSelected(option);
  }

  function check() {
    if (!question || selected === null || checked) return;
    const next = [...answers];
    next[index] = selected;
    setAnswers(next);
    setChecked(true);
    if (selected !== question.answer) setHearts(value => Math.max(0, value - 1));
  }

  function proceed() {
    if (!checked || !lesson) return;
    const last = index >= total - 1;
    if (last) {
      void save(answers, false);
    } else if (hearts <= 0) {
      void save(answers, true);
    } else {
      setIndex(index + 1);
      setSelected(null);
      setChecked(false);
    }
  }

  function retrySave() {
    if (phase.name === 'saveFailed') void save(answers, phase.outOfHearts);
  }

  return {
    phase, question, index, total, selected, checked, correct, hearts, answers,
    retryStart: start, choose, check, proceed, retrySave,
  };
}
