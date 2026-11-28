import { callAction } from '@/lib/bridge';
import type { Language } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import type { Outcome } from '../api';
import { parseVoicePosition, type VoicePosition } from './model';
import { strings } from './strings';

const POSITION_TIMEOUT_MS = 6_000;

export async function savePosition(
  lessonId: string, position: VoicePosition, language: Language,
): Promise<Outcome<true>> {
  const response = await callAction('saveVoicePosition', {
    lesson_id: lessonId, position: JSON.stringify(position),
  }, language, POSITION_TIMEOUT_MS);
  if (response.kind === 'error' || response.kind === 'unauthorized') return response;
  return response.kind === 'ok' && response.data?.ok === true
    ? { kind: 'ok', value: true }
    : { kind: 'error', message: strings[language].saveFailed };
}

export async function loadPosition(lessonId: string, language: Language): Promise<Outcome<VoicePosition | null>> {
  const response = await callAction('loadVoicePosition', { lesson_id: lessonId }, language, POSITION_TIMEOUT_MS);
  if (response.kind === 'error' || response.kind === 'unauthorized') return response;
  if (response.kind === 'ok' && response.data?.ok === true) {
    if (response.data.position === null) return { kind: 'ok', value: null };
    const position = parseVoicePosition(response.data.position);
    if (position) return { kind: 'ok', value: position };
  }
  return { kind: 'error', message: strings[language].loadFailed };
}

export async function loadLessonLanguage(lessonId: string): Promise<Language | null> {
  // The shared phone lesson parser omits lang. Read the same field used by openLesson under the user's RLS session.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), POSITION_TIMEOUT_MS);
  try {
    const { data, error } = await supabase.from('path_lessons').select('lang')
      .eq('id', lessonId).abortSignal(controller.signal).maybeSingle();
    return !error && (data?.lang === 'bg' || data?.lang === 'en') ? data.lang : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
