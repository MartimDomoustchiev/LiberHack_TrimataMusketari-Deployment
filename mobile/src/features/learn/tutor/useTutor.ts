import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useApp } from '@/lib/app-context';
import { useFeatureStrings } from '@/lib/feature-strings';
import { askTutor, loadTutorHistory } from './api';
import {
  addTurn, canSend, prepareMessage, setReplyText, settleTurn, shouldLoadHistory,
  type ChatMessage, type HistoryState, type TutorContext,
} from './model';
import { strings } from './strings';

/**
 * One lesson's conversation with the AI tutor. `open` is whether the sheet is showing: the earlier messages are read the
 * first time it opens, and an answer on its way is dropped when it closes. `context` (where the learner is) is read when a
 * question is sent, not when the sheet opened.
 */
export function useTutor({ context, open }: { context: TutorContext; open: boolean }) {
  const { session, language } = useApp();
  const userId = session?.user.id;
  const s = useFeatureStrings(strings);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryState>('idle');
  const contextRef = useRef(context);
  const chatSize = useRef(0);
  const historyRef = useRef<HistoryState>('idle');
  const mounted = useRef(false);
  const active = useRef<AbortController | null>(null);
  const counter = useRef(0);

  // what a question sent now should see (the learner may have moved on since the sheet opened)
  useEffect(() => {
    contextRef.current = context;
    chatSize.current = chat.length;
  });

  function markHistory(state: HistoryState) {
    historyRef.current = state;
    setHistory(state);
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      active.current?.abort();
    };
  }, []);

  // closing the sheet stops the answer that is still arriving
  useEffect(() => {
    if (!open) active.current?.abort();
  }, [open]);

  // Earlier messages, once. If they could not be read, the next opening tries again, but never over a conversation that
  // has started meanwhile (its messages are saved on the server too, so they would show twice).
  useEffect(() => {
    if (!open || !userId) return;
    if (!shouldLoadHistory(historyRef.current, chatSize.current)) return;
    markHistory('loading');
    void loadTutorHistory(userId, context.lessonId).then(earlier => {
      if (!mounted.current) return;
      if (earlier === null) {
        markHistory('failed');
      } else {
        setChat(current => [...earlier, ...current]);
        markHistory('ready');
      }
    });
  }, [open, userId, context.lessonId]);

  function announce(text: string) {
    void AccessibilityInfo.announceForAccessibility(text);
  }

  async function send() {
    if (active.current) return;
    const prepared = prepareMessage(draft);
    if (!prepared.ok) {
      if (prepared.reason === 'tooLong') setError(s.tooLong);
      return;
    }
    if (!canSend(draft, { sending, loadingHistory: history === 'loading' })) return;

    const controller = new AbortController();
    active.current = controller;
    counter.current += 1;
    const question: ChatMessage = { id: `question-${counter.current}`, role: 'user', content: prepared.message };
    const reply: ChatMessage = { id: `reply-${counter.current}`, role: 'assistant', content: '' };
    setChat(current => addTurn(current, question, reply));
    setDraft('');
    setError(null);
    setSending(true);

    const outcome = await askTutor({
      context: contextRef.current,
      message: prepared.message,
      language,
      signal: controller.signal,
      // the text so far, in place: the answer grows inside its bubble
      onText: text => {
        if (mounted.current && !controller.signal.aborted) setChat(current => setReplyText(current, reply.id, text));
      },
    });
    if (active.current === controller) active.current = null;
    if (!mounted.current) return;
    setSending(false);

    const settled = settleTurn(outcome, { questionId: question.id, replyId: reply.id, message: prepared.message }, {
      tutor: s.tutor, interrupted: s.interrupted, signedOut: s.signedOut, said: s.said,
    });
    setChat(settled.update);
    if (settled.draft !== undefined) setDraft(settled.draft);
    if (settled.error !== undefined) setError(settled.error);
    // one announcement when the answer is complete (or something went wrong), not one for every chunk
    if (settled.announce) announce(settled.announce);
  }

  return {
    chat, draft, setDraft, sending, error,
    loadingHistory: history === 'loading',
    canSend: canSend(draft, { sending, loadingHistory: history === 'loading' }),
    send,
  };
}
