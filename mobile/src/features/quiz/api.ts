import { callAction, type BridgeResponse, type MobileAction } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import { finalAnswers, readLessonResult, readStartedLesson, type LessonResult, type StartedLesson } from './model';

/**
 * The website's bridge already runs startLesson and finishLesson (src/app/api/mobile/[action]/route.ts),
 * but the app's MobileAction list in src/lib/bridge.ts doesn't name them yet and this feature may not
 * edit that file. TODO when merging: add 'startLesson' | 'finishLesson' to MobileAction and drop the cast.
 */
type QuizAction = 'startLesson' | 'finishLesson';
const call = callAction as (
  name: MobileAction | QuizAction, fields: Record<string, string>, language: Language,
) => Promise<BridgeResponse>;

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
  const response = await call('startLesson', { step_id: stepId, lesson_no: String(lessonNo) }, language);
  return outcome(response, readStartedLesson, fallback);
}

/** Sends the chosen options (-1 for unanswered); the server scores them, takes hearts and awards XP. */
export async function finishLesson(
  lessonId: string, chosen: number[], total: number, language: Language, fallback: string,
): Promise<Outcome<LessonResult>> {
  const answers = JSON.stringify(finalAnswers(chosen, total));
  const response = await call('finishLesson', { lesson_id: lessonId, answers }, language);
  return outcome(response, readLessonResult, fallback);
}
