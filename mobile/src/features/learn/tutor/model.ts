/**
 * The "Ask AI" tutor on the phone, pure logic: what the website's tutor route accepts (src/lib/learn/tutor.ts), the
 * context sent with a question, the conversation as the sheet shows it and the answers of the route. No React Native or
 * `@/` imports, so the tests can load it.
 */

/** Same as MAX_TUTOR_MESSAGE_LENGTH in src/lib/learn/tutor.ts: the server refuses a longer question. */
export const MAX_TUTOR_MESSAGE_LENGTH = 500;
/** How many earlier messages the sheet shows when it opens. */
export const TUTOR_HISTORY_LIMIT = 20;

/** The request fields that say where the learner is (the shape of TutorContext in src/lib/learn/api.ts). */
export type TutorContext = {
  lessonId: string;
  mode: 'lesson' | 'exercise';
  sectionId?: string;
  questionId?: string;
  /** True once the learner pressed Check on this question: only then may the tutor discuss the answer. */
  checked?: boolean;
};

/** What the lesson screen is showing. */
export type TutorScreen =
  | { phase: 'reading'; sectionId?: string }
  | { phase: 'exercise'; questionId: string | undefined; checked: boolean };

/**
 * The context for a question asked now. The server rejects unknown fields, so a field that does not apply is left out
 * (not sent as undefined): reading has no question and nothing to check.
 */
export function buildTutorContext(lessonId: string, screen: TutorScreen): TutorContext {
  if (screen.phase === 'reading') {
    return screen.sectionId ? { lessonId, mode: 'lesson', sectionId: screen.sectionId } : { lessonId, mode: 'lesson' };
  }
  return screen.questionId
    ? { lessonId, mode: 'exercise', questionId: screen.questionId, checked: screen.checked }
    : { lessonId, mode: 'exercise', checked: screen.checked };
}

export type PreparedMessage = { ok: true; message: string } | { ok: false; reason: 'empty' | 'tooLong' };

/** The question as the server will read it: trimmed first, then 1 to 500 characters (it trims before counting too). */
export function prepareMessage(draft: string): PreparedMessage {
  const message = draft.trim();
  if (message.length === 0) return { ok: false, reason: 'empty' };
  if (message.length > MAX_TUTOR_MESSAGE_LENGTH) return { ok: false, reason: 'tooLong' };
  return { ok: true, message };
}

/** The Send button: a usable question, and no answer on its way or earlier messages still loading. */
export function canSend(draft: string, busy: { sending: boolean; loadingHistory: boolean }): boolean {
  return !busy.sending && !busy.loadingHistory && prepareMessage(draft).ok;
}

// ---------------------------------------------------------------- the conversation

/** `incomplete`: the answer stopped before its end (a dropped connection, or the sheet was closed); the text is what arrived. */
export type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; incomplete?: boolean };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Saved messages of this lesson → the chat, oldest first. `rows` come newest first, as the query orders them (the
 * website's route reads its history the same way), and only the newest `limit` are kept. A row that is not a
 * user or assistant message with text is dropped before counting.
 */
export function parseHistory(rows: unknown, limit = TUTOR_HISTORY_LIMIT): ChatMessage[] {
  if (!Array.isArray(rows)) return [];
  const chat: ChatMessage[] = [];
  for (const row of rows) {
    if (chat.length >= limit) break;
    if (!record(row)) continue;
    const { id, message_role: role, message_content: content } = row;
    if (typeof id !== 'string' || !id) continue;
    if (role !== 'user' && role !== 'assistant') continue;
    if (typeof content !== 'string' || !content.trim()) continue;
    chat.push({ id, role, content });
  }
  return chat.reverse();
}

export type HistoryState = 'idle' | 'loading' | 'ready' | 'failed';

/**
 * Whether opening the sheet should read the earlier messages: the first time, and again after a failed read, but never
 * over a conversation that has started meanwhile (the server saved its messages too, so they would show twice).
 */
export function shouldLoadHistory(state: HistoryState, chatSize: number): boolean {
  return state === 'idle' || (state === 'failed' && chatSize === 0);
}

/** A question and the (still empty) answer that is about to arrive. */
export function addTurn(chat: readonly ChatMessage[], question: ChatMessage, reply: ChatMessage): ChatMessage[] {
  return [...chat, question, reply];
}

/** The answer so far: the whole text that has arrived, not only the newest piece. */
export function setReplyText(chat: readonly ChatMessage[], replyId: string, content: string): ChatMessage[] {
  return chat.map(message => (message.id === replyId ? { ...message, content } : message));
}

/** Takes a question and its answer out again (the server refused it, so the learner can edit and send it again). */
export function removeTurn(chat: readonly ChatMessage[], questionId: string, replyId: string): ChatMessage[] {
  return chat.filter(message => message.id !== questionId && message.id !== replyId);
}

/** An answer that stopped early keeps what arrived, marked as incomplete; one that never started is dropped. */
export function endReplyEarly(chat: readonly ChatMessage[], replyId: string): ChatMessage[] {
  const reply = chat.find(message => message.id === replyId);
  if (!reply) return [...chat];
  if (!reply.content) return chat.filter(message => message.id !== replyId);
  return chat.map(message => (message.id === replyId ? { ...message, incomplete: true } : message));
}

// ---------------------------------------------------------------- the route's answers

/**
 * How asking ended. `error`: the server's own text (or ours) and nothing arrived. `interrupted`: the connection dropped
 * after text had started, which is kept. `aborted`: the sheet was closed.
 */
export type AskOutcome =
  | { kind: 'ok'; text: string }
  | { kind: 'error'; message: string }
  | { kind: 'interrupted'; text: string }
  | { kind: 'aborted'; text: string }
  | { kind: 'unauthorized' };

/** The `error` text of a JSON error body ({ error: '...' }), or null for anything else (an HTML page, no body). */
export function readErrorText(payload: unknown): string | null {
  if (!record(payload) || typeof payload.error !== 'string') return null;
  const message = payload.error.trim();
  return message ? message : null;
}

/** The words `settleTurn` needs from the app's strings. */
export type TurnWords = { tutor: string; interrupted: string; signedOut: string; said: (who: string, text: string) => string };

/** What to do once asking has ended: how the chat changes and what, if anything, to put back, show and announce. */
export type Settled = {
  update: (chat: readonly ChatMessage[]) => ChatMessage[];
  /** The question's text, put back in the input so it can be edited and sent again. */
  draft?: string;
  error?: string;
  /** For screen readers: said once, when the answer is complete or something went wrong. */
  announce?: string;
};

/**
 * Where a question and its answer end up for each way asking can end. A complete answer stays. An answer cut short (a
 * dropped connection, a closed sheet) keeps the text that arrived, marked incomplete; a dropped connection also says so.
 * A question the server did not take (a refusal, a signed-out session, nothing reached it) is taken back out and its text
 * returned to the input, with the server's own words for why.
 */
export function settleTurn(
  outcome: AskOutcome, turn: { questionId: string; replyId: string; message: string }, words: TurnWords,
): Settled {
  const { questionId, replyId, message } = turn;
  switch (outcome.kind) {
    case 'ok':
      return { update: chat => setReplyText(chat, replyId, outcome.text), announce: words.said(words.tutor, outcome.text) };
    case 'aborted':
      return { update: chat => endReplyEarly(chat, replyId) };
    case 'interrupted':
      return { update: chat => endReplyEarly(chat, replyId), error: words.interrupted, announce: words.interrupted };
    default: {
      const error = outcome.kind === 'unauthorized' ? words.signedOut : outcome.message;
      return { update: chat => removeTurn(chat, questionId, replyId), draft: message, error, announce: error };
    }
  }
}
