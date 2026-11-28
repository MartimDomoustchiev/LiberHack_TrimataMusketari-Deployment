import { callAction, type BridgeResponse } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import {
  exerciseAnswers, readFinishedExercise, readMentorNote, readOpenedLesson,
  type FinishedExercise, type MentorNote, type OpenedLesson,
} from './model';

export type Outcome<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'error'; message: string; reason?: string }
  | { kind: 'unauthorized' };

function outcome<T>(
  response: BridgeResponse, read: (data: Record<string, unknown> | undefined) => T | null, fallback: string,
): Outcome<T> {
  if (response.kind === 'unauthorized' || response.kind === 'error') return response;
  const value = response.kind === 'ok' ? read(response.data) : null;
  return value ? { kind: 'ok', value } : { kind: 'error', message: fallback };
}

/**
 * The first time a lesson is opened, the server has the AI write it. The website allows that two minutes (maxDuration of
 * its lesson page and of the bridge route), so the app waits a little longer than that. A retry after a timeout reads the
 * lesson the server saved meanwhile, without another AI call.
 */
export const OPEN_LESSON_TIMEOUT_MS = 125_000;
const MENTOR_TIMEOUT_MS = 45_000;

async function requestLesson(lessonId: string, language: Language, fallback: string): Promise<Outcome<OpenedLesson>> {
  const response = await callAction('openLesson', { lesson_id: lessonId }, language, OPEN_LESSON_TIMEOUT_MS);
  return outcome(response, data => readOpenedLesson(data, lessonId), fallback);
}

// Closing and reopening while the AI writes should share one request. Finished requests are never kept: only the
// server knows whether the lesson is still unlocked.
const opening = new Map<string, Promise<Outcome<OpenedLesson>>>();
export function openLesson(userId: string, lessonId: string, language: Language, fallback: string) {
  const key = JSON.stringify([userId, lessonId, language]);
  const pending = opening.get(key);
  if (pending) return pending;
  const request = requestLesson(lessonId, language, fallback).finally(() => opening.delete(key));
  opening.set(key, request);
  return request;
}

/** Sends the chosen options (-1 for unanswered); the server scores them, saves the attempt and awards XP. */
export async function finishExercise(
  lessonId: string, chosen: number[], total: number, language: Language, fallback: string,
): Promise<Outcome<FinishedExercise>> {
  const response = await callAction('finishExercise', { lesson_id: lessonId, answers: exerciseAnswers(chosen, total) }, language);
  return outcome(response, data => readFinishedExercise(data, total), fallback);
}

/** Tells the server the lesson text was read, and for how long. Nothing depends on it, so a failure is only reported. */
export async function markLessonRead(lessonId: string, seconds: number, language: Language): Promise<boolean> {
  const time = String(Math.max(0, Math.min(7200, Math.round(Number.isFinite(seconds) ? seconds : 0))));
  const response = await callAction('markLessonRead', { lesson_id: lessonId, time_spent_s: time, replays: '0' }, language);
  return response.kind === 'ok';
}

/** The mentor's note on a saved attempt, or null when the mentor is not available (the lesson result stands without it). */
export async function reviewAttempt(attemptId: string, language: Language): Promise<MentorNote | null> {
  const response = await callAction('reviewAttempt', { attempt_id: attemptId }, language, MENTOR_TIMEOUT_MS);
  return response.kind === 'ok' ? readMentorNote(response.data) : null;
}
