import { callAction, type BridgeResponse } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import type { Outcome } from '../api';
import { readInterviewReply, type InterviewReply, type SavedInterview } from './model';

/**
 * The server asks and scores with the AI: the first question is written before it answers (start), the next one before it
 * answers an answer, and the whole transcript is scored at the end (finish, the longest). The website's own pages wait
 * for the same calls without a limit of their own.
 */
export const START_TIMEOUT_MS = 60_000;
export const ANSWER_TIMEOUT_MS = 60_000;
export const FINISH_TIMEOUT_MS = 90_000;

function outcome<T>(
  response: BridgeResponse, read: (data: Record<string, unknown> | undefined) => T | null, fallback: string,
): Outcome<T> {
  if (response.kind === 'unauthorized' || response.kind === 'error') return response;
  const value = response.kind === 'ok' ? read(response.data) : null;
  return value ? { kind: 'ok', value } : { kind: 'error', message: fallback };
}

async function requestStart(chapterId: string, language: Language, fallback: string): Promise<Outcome<InterviewReply>> {
  const response = await callAction('startInterview', { chapter_id: chapterId }, language, START_TIMEOUT_MS);
  return outcome(response, data => readInterviewReply(data), fallback);
}

// Leaving while the first question is written and coming back would start twice: the second start asks the AI again, then
// loses the race to open the session and answers "moved on". Overlapping starts share one request; finished ones are never
// kept, because only the server knows whether the chapter is still open.
const starting = new Map<string, Promise<Outcome<InterviewReply>>>();

/**
 * Opens the interview of a chapter, or resumes the open one (no AI call then), or answers with the saved result of a
 * passed interview or one in its cooldown. A locked chapter, a missing one and so on come back as the server's message.
 */
export function startInterview(userId: string, chapterId: string, language: Language, fallback: string) {
  const key = JSON.stringify([userId, chapterId, language]);
  const pending = starting.get(key);
  if (pending) return pending;
  const request = requestStart(chapterId, language, fallback).finally(() => starting.delete(key));
  starting.set(key, request);
  return request;
}

/**
 * Sends one answer exactly as typed (the server checks its length itself and trims it) for the question number on screen.
 * The server answers with the chat including the next question, or with the saved result if the interview ended meanwhile.
 */
export async function sendAnswer(
  sessionId: string, answer: string, questionNumber: number, language: Language, fallback: string,
): Promise<Outcome<InterviewReply>> {
  const response = await callAction(
    'answerInterview',
    { session_id: sessionId, answer, question_number: String(questionNumber) },
    language, ANSWER_TIMEOUT_MS,
  );
  return outcome(response, data => readInterviewReply(data, sessionId), fallback);
}

/** Has the server score the finished chat. Repeating it after a lost answer is safe: a finished interview answers with its result. */
export async function finishInterview(sessionId: string, language: Language, fallback: string): Promise<Outcome<SavedInterview>> {
  const response = await callAction('finishInterview', { session_id: sessionId }, language, FINISH_TIMEOUT_MS);
  return outcome(response, data => {
    const reply = readInterviewReply(data, sessionId);
    return reply?.kind === 'saved' ? reply.saved : null;
  }, fallback);
}
