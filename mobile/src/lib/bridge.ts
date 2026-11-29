import type { Language } from './i18n';
import { supabase } from './supabase';

/**
 * Calls the website's mobile bridge (POST /api/mobile/<action>): the website runs its own server action
 * for the signed-in user, with the same validation, bad-word filter, limits, AI quota and emails.
 * Field names are the ones the website's form sends — read the action in src/app/actions/*.ts.
 */
export type MobileAction =
  | 'addAchievement' | 'updateAchievement' | 'deleteAchievement'
  | 'applyToListing' | 'draftCoverLetter' | 'withdrawApplication' | 'toggleSaved' | 'addSkillsToPath'
  | 'regeneratePath' | 'translatePath' | 'updateStep' | 'addStep' | 'deleteStep' | 'moveStep'
  | 'generateCv' | 'saveCv' | 'guidedAnswers'
  | 'sendConnectionRequest' | 'respondToRequest' | 'removeConnection' | 'sendMessage' | 'submitReport'
  | 'completeOnboarding' | 'changeName' | 'changeCompany' | 'updateSettings' | 'updateDiscoverable'
  | 'createCompany' | 'updateCompany' | 'addCompanyOwner' | 'removeCompanyOwner' | 'leaveCompany'
  | 'saveListing' | 'setListingStatus' | 'deleteListing'
  | 'jobsFeed' | 'startJobSearch' | 'jobRun'
  | 'uploadAvatar' | 'removeAvatar'
  | 'startLesson' | 'finishLesson'
  | 'openLesson' | 'finishExercise' | 'gradeTask' | 'markLessonRead' | 'reviewAttempt' | 'createLearningPath'
  | 'saveVoicePosition' | 'loadVoicePosition'
  | 'startReviewTest' | 'answerReviewQuestion' | 'startInterview' | 'answerInterview' | 'finishInterview';

/** A file for multipart upload (React Native's FormData accepts this shape). */
export type BridgeFile = { uri: string; name: string; type: string };

export type BridgeResponse =
  | { kind: 'ok'; message?: string; text?: string; added?: number; data?: Record<string, unknown> }
  | { kind: 'redirect'; path: string }
  | { kind: 'unauthorized' }
  /** `reason` is the action's own code when it sends one (v3 lessons: off, not_found, locked, not_ready, quota, ...). */
  | { kind: 'error'; message: string; reason?: string };

const MESSAGES = {
  bg: {
    unreachable: 'Не успяхме да се свържем с OneForAll. Опитай отново.',
    tooLarge: 'Файлът е твърде голям.',
  },
  en: {
    unreachable: "Couldn't reach OneForAll. Please try again.",
    tooLarge: 'The file is too large.',
  },
} as const;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function parseResponse(response: Response, language: Language): Promise<BridgeResponse> {
  const labels = MESSAGES[language];
  const failure = { kind: 'error', message: labels.unreachable } as const;
  if (response.status === 401) return { kind: 'unauthorized' };
  if (response.status === 413) return { kind: 'error', message: labels.tooLarge };
  if (!response.ok) return failure; // includes Vercel's 403 HTML bot check
  const body: unknown = await response.json().catch(() => null);
  if (!record(body) || body.ok !== true) return failure;
  if (typeof body.redirect === 'string') return { kind: 'redirect', path: body.redirect };
  if (body.result === null || body.result === undefined) return { kind: 'ok' };
  const result = body.result;
  if (!record(result)) return failure;
  if (typeof result.error === 'string') {
    return typeof result.reason === 'string' ? { kind: 'error', message: result.error, reason: result.reason }
      : { kind: 'error', message: result.error };
  }
  if (result.ok === false) return failure;
  return {
    kind: 'ok',
    text: typeof result.text === 'string' ? result.text : undefined,
    message: typeof result.message === 'string' ? result.message : undefined,
    added: typeof result.added === 'number' ? result.added : undefined,
    data: result,
  };
}

/** Every call gives up after this long, unless the caller needs more (an AI that writes a whole lesson). */
export const DEFAULT_TIMEOUT_MS = 30_000;

export async function callAction(
  name: MobileAction,
  fields: Record<string, string | BridgeFile> = {},
  language: Language = 'bg',
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<BridgeResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const base = process.env.EXPO_PUBLIC_WEB_URL;
    if (!base) return { kind: 'error', message: MESSAGES[language].unreachable };
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      // React Native's FormData takes { uri, name, type } objects for files
      body.append(key, value as unknown as Blob);
    }
    // a fresh access token for every call; the refresh token never leaves the phone
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    const token = data.session?.access_token;
    let reply: BridgeResponse = { kind: 'unauthorized' };
    if (token) {
      const response = await fetch(`${base.replace(/\/$/, '')}/api/mobile/${name}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'x-lang': language },
        body,
        signal: controller.signal,
      });
      reply = await parseResponse(response, language);
    }
    if (reply.kind === 'unauthorized') await supabase.auth.signOut({ scope: 'local' });
    return reply;
  } catch {
    return { kind: 'error', message: MESSAGES[language].unreachable };
  } finally {
    clearTimeout(timeout);
  }
}
