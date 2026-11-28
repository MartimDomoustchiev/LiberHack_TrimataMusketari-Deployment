import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { answerReview, startReview, startWhenReady } from './api';
import {
  isReviewId, readFailureReason, recoveryFor,
  type CompleteState, type QuestionState, type Recovery, type ReviewFailureReason, type ReviewFeedback, type ReviewState,
  type ReviewSummary,
} from './model';
import { strings } from './strings';

export type Failure = { step: 'start' | 'answer'; message: string; reason: ReviewFailureReason | null; recovery: Recovery };

export type Phase =
  | { name: 'loading' }
  /** `again` is the answer to send once more, when the failure came from sending one. */
  | { name: 'failed'; failure: Failure; again: { state: QuestionState; selected: number } | null }
  | { name: 'clean' }
  | { name: 'question'; state: QuestionState; selected: number | null; checking: boolean }
  | { name: 'feedback'; state: QuestionState; feedback: ReviewFeedback; next: QuestionState | CompleteState }
  | { name: 'complete'; summary: ReviewSummary };

function show(state: ReviewState): Phase {
  if (state.status === 'clean') return { name: 'clean' };
  if (state.status === 'complete') return { name: 'complete', summary: state.summary };
  return { name: 'question', state, selected: null, checking: false };
}

/**
 * One review test: start or resume it (the server writes the questions the first time), answer one question at a time,
 * and see the summary. The server keeps every answer, so leaving in the middle loses nothing: starting again continues
 * at the first question not answered yet.
 */
export function useReviewTest(attemptId: string) {
  const { session, language } = useApp();
  const userId = session?.user.id;
  const s = useFeatureStrings(strings);
  const [phase, setPhase] = useState<Phase>(() => isReviewId(attemptId)
    ? { name: 'loading' }
    : { name: 'failed', failure: { step: 'start', message: s.notFound, reason: 'notFound', recovery: 'none' }, again: null });
  const [load, setLoad] = useState(0);
  const alive = useRef(false);
  const sending = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (!userId || !isReviewId(attemptId)) return;
    let current = true;
    const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
    void startWhenReady(() => startReview(userId, attemptId, language, s.unreadable), pause, () => !current).then(outcome => {
      if (!outcome) return;
      if (outcome.kind === 'ok') {
        setPhase(show(outcome.value));
        return;
      }
      const reason = outcome.kind === 'error' ? readFailureReason(outcome.reason) : null;
      setPhase({
        name: 'failed', again: null,
        failure: {
          step: 'start', reason, recovery: recoveryFor('start', reason),
          message: outcome.kind === 'error' ? outcome.message : s.unreadable,
        },
      });
    });
    return () => { current = false; };
  }, [userId, attemptId, language, s.unreadable, load]);

  function reload() {
    setPhase({ name: 'loading' });
    setLoad(value => value + 1);
  }

  async function send(state: QuestionState, selected: number) {
    // a second tap while the first answer is on its way must not send another
    if (!userId || sending.current) return;
    sending.current = true;
    setPhase({ name: 'question', state, selected, checking: true });
    try {
      const outcome = await answerReview(userId, state, selected, language, s.unreadable);
      if (!alive.current) return;
      if (outcome.kind === 'ok') {
        setPhase({ name: 'feedback', state, feedback: outcome.value.feedback, next: outcome.value.state });
        return;
      }
      const reason = outcome.kind === 'error' ? readFailureReason(outcome.reason) : null;
      setPhase({
        name: 'failed', again: { state, selected },
        failure: {
          step: 'answer', reason, recovery: recoveryFor('answer', reason),
          message: outcome.kind === 'error' ? outcome.message : s.unreadable,
        },
      });
    } finally {
      sending.current = false;
    }
  }

  function choose(option: number) {
    if (phase.name === 'question' && !phase.checking) setPhase({ ...phase, selected: option });
  }

  function check() {
    if (phase.name === 'question' && !phase.checking && phase.selected !== null) void send(phase.state, phase.selected);
  }

  function proceed() {
    if (phase.name === 'feedback') setPhase(show(phase.next));
  }

  /** The button next to Back after a failure: send the answer again, or ask for the review again. */
  function retry() {
    if (phase.name !== 'failed') return;
    if (phase.failure.recovery === 'again' && phase.again) void send(phase.again.state, phase.again.selected);
    else if (phase.failure.recovery !== 'none') reload();
  }

  return { phase, choose, check, proceed, retry };
}
