import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import type { Outcome } from '../api';
import { finishInterview, sendAnswer, startInterview } from './api';
import {
  canFinish, canSend, isAwaitingAnswer, limitAnswer, recoverAfterFailure, type InterviewReply, type InterviewSession,
  type SavedInterview,
} from './model';
import { strings } from './strings';

type Phase =
  | { name: 'starting' }
  | { name: 'failed'; message: string; reason?: string }
  | { name: 'chat'; session: InterviewSession }
  /** `fresh`: finished just now; otherwise the saved result of an earlier interview (passed, or in its cooldown). */
  | { name: 'result'; saved: SavedInterview; fresh: boolean };

/** What the screen waits for: the next question, the score, or the server's state after something went wrong. */
export type Busy = 'answer' | 'finish' | 'resync' | null;

function phaseOf(reply: InterviewReply, fresh: boolean): Phase {
  return reply.kind === 'session' ? { name: 'chat', session: reply.session } : { name: 'result', saved: reply.saved, fresh };
}

/**
 * One chapter interview: open or resume it (the server writes the first question), answer question after question, finish
 * and see the result. The server holds the truth (transcript, question number, cooldown); this keeps the screen in step
 * with it, also when a request got lost on the way.
 */
export function useInterview(chapterId: string) {
  const { session: auth, language, refresh } = useApp();
  const userId = auth?.user.id;
  const s = useFeatureStrings(strings);
  const [phase, setPhase] = useState<Phase>({ name: 'starting' });
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const alive = useRef(false);
  // one request at a time; a double tap comes before the state above has changed
  const working = useRef(false);

  useEffect(() => {
    alive.current = true;
    let current = true;
    if (userId) {
      void startInterview(userId, chapterId, language, s.unreadable).then(outcome => {
        if (!current) return;
        if (outcome.kind === 'ok') {
          setPhase(phaseOf(outcome.value, false));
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
  }, [userId, chapterId, language, s.unreadable, retry]);

  function retryStart() {
    setPhase({ name: 'starting' });
    setRetry(value => value + 1);
  }

  function show(reply: InterviewReply) {
    setPhase(phaseOf(reply, true));
    // a passed chapter changes the learning path (a test-out chapter counts as skipped)
    if (reply.kind === 'saved') void refresh();
  }

  async function exclusive(task: Exclude<Busy, null>, action: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(task);
    setError(null);
    try {
      await action();
    } finally {
      working.current = false;
      if (alive.current) setBusy(null);
    }
  }

  /**
   * After a failed send or finish: ask the server where the interview stands. Starting again resumes the open one without
   * the AI and gives the result of a finished one. The bridge hands over only a message when the chat has moved on, and a
   * request that timed out may have been saved all the same (what to do with the answer: recoverAfterFailure).
   */
  async function resync(before: InterviewSession, message: string) {
    setBusy('resync');
    const outcome = userId ? await startInterview(userId, chapterId, language, s.unreadable) : null;
    if (!alive.current) return;
    const recovery = recoverAfterFailure(before, outcome?.kind === 'ok' ? outcome.value : null, message, s.movedOn);
    if (recovery.clearDraft) setDraft('');
    setError(recovery.error);
    if (recovery.reply) show(recovery.reply);
  }

  async function settle(before: InterviewSession, outcome: Outcome<InterviewReply>) {
    if (!alive.current) return;
    if (outcome.kind === 'ok') {
      setDraft('');
      show(outcome.value);
    } else if (outcome.kind === 'error') {
      await resync(before, outcome.message);
    }
    // signed out: the bridge has ended the session and the app leaves this screen
  }

  function send() {
    if (phase.name !== 'chat' || working.current) return;
    const { session } = phase;
    if (!isAwaitingAnswer(session) || !canSend(draft, false)) return;
    // the question number on screen is the one the server expects: another number means the chat changed
    void exclusive('answer', async () => {
      await settle(session, await sendAnswer(session.id, draft, session.questionCount, language, s.unreadable));
    });
  }

  function finish() {
    if (phase.name !== 'chat' || working.current || !canFinish(phase.session)) return;
    const { session } = phase;
    void exclusive('finish', async () => {
      const outcome = await finishInterview(session.id, language, s.unreadable);
      await settle(session, outcome.kind === 'ok' ? { kind: 'ok', value: { kind: 'saved', saved: outcome.value } } : outcome);
    });
  }

  /** The dead end that should not happen (no open question and nothing to finish): ask the server again. */
  function reload() {
    if (phase.name !== 'chat' || working.current) return;
    const { session } = phase;
    void exclusive('resync', () => resync(session, s.stuck));
  }

  return {
    phase, draft, busy, error, retryStart, send, finish, reload,
    setDraft: (value: string) => setDraft(limitAnswer(value)),
  };
}
