import { callAction, type BridgeResponse } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import { finalAnswers, readLessonResult, readStartedLesson, type LessonResult, type StartedLesson } from './model';

export type Outcome<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'error'; message: string }
  | { kind: 'unauthorized' };

function outcome<T>(
  response: BridgeResponse, read: (data: Record<string, unknown> | undefined) => T | null, fallback: string,
): Outcome<T> {
  if (response.kind === 'unauthorized') return response;
  if (response.kind === 'error') return response;
  const value = response.kind === 'ok' ? read(response.data) : null;
  return value ? { kind: 'ok', value } : { kind: 'error', message: fallback };
}

/** Opens (and the first time, has the AI write) lesson `lessonNo` of a path step. */
export async function startLesson(
  stepId: string, lessonNo: number, language: Language, fallback: string,
): Promise<Outcome<StartedLesson>> {
  const response = await callAction('startLesson', { step_id: stepId, lesson_no: String(lessonNo) }, language);
  return outcome(response, data => readStartedLesson(data, lessonNo), fallback);
}

/** Sends the chosen options (-1 for unanswered); the server scores them, takes hearts and awards XP. */
export async function finishLesson(
  lessonId: string, chosen: number[], total: number, language: Language, fallback: string,
): Promise<Outcome<LessonResult>> {
  const answers = JSON.stringify(finalAnswers(chosen, total));
  const response = await callAction('finishLesson', { lesson_id: lessonId, answers }, language);
  return outcome(response, data => readLessonResult(data, total), fallback);
}

// Closing and reopening during generation should share the same request. Completed starts are never
// memoized: only the server knows the current hearts, locks and cached questions.
const opening = new Map<string, Promise<Outcome<StartedLesson>>>();
export function openLesson(userId: string, stepId: string, lessonNo: number, language: Language, fallback: string) {
  const key = JSON.stringify([userId, stepId, lessonNo, language]);
  const pending = opening.get(key);
  if (pending) return pending;
  const request = startLesson(stepId, lessonNo, language, fallback).finally(() => opening.delete(key));
  opening.set(key, request);
  return request;
}
