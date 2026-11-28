import type { LessonSection } from '../model';
import { strings as quizStrings } from '../../quiz/strings';

export type LessonLanguage = 'bg' | 'en';
export type VoicePosition = {
  mode: 'lesson' | 'exercise';
  sectionId: string;
  charIndex: number;
  questionId?: string;
};
export type VoiceItem = { mode: VoicePosition['mode']; id: string; heading: string; text: string };
export type DeviceVoice = { identifier: string; language: string };
export type VoiceCursor = { index: number; charIndex: number };

const LOCALES = { bg: 'bg-BG', en: 'en-US' };
export const voiceLocale = (tag: string) => tag.replace(/_/g, '-');

export function pickVoice(voices: readonly DeviceVoice[], lang: LessonLanguage): DeviceVoice | null {
  const locale = LOCALES[lang].toLowerCase();
  const tag = (voice: DeviceVoice) => voiceLocale(voice.language).toLowerCase();
  return voices.find(voice => tag(voice) === locale)
    ?? voices.find(voice => tag(voice).split('-')[0] === lang)
    ?? null;
}

export function lessonVoiceItems(sections: readonly LessonSection[]): VoiceItem[] {
  return sections.map(({ id, heading, speakable, body }) => ({
    mode: 'lesson', id, heading: heading.trim(),
    // Saved character offsets refer to the body, also on the website.
    text: speakable.trim() ? speakable : body,
  }));
}

export function questionVoiceItem(
  question: { id?: string; prompt: string; options: readonly string[] },
  index: number,
  lang: LessonLanguage,
): VoiceItem {
  const { blank, markers } = quizStrings[lang];
  const options = question.options.map((option, i) => `${markers[i]}) ${option}`).join(', ');
  return {
    mode: 'exercise', id: question.id || `q${index + 1}`, heading: '',
    text: `${question.prompt.replaceAll('___', blank)}\n${options}`,
  };
}

const validId = (id: unknown): id is string => typeof id === 'string' && !!id.trim() && id.length <= 20;

export function parseVoicePosition(value: unknown): VoicePosition | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const { mode, sectionId, charIndex, questionId } = value as Record<string, unknown>;
  if (Object.keys(value).some(key => !['mode', 'sectionId', 'charIndex', 'questionId'].includes(key))) return null;
  if ((mode !== 'lesson' && mode !== 'exercise') || !validId(sectionId)) return null;
  if (typeof charIndex !== 'number' || !Number.isInteger(charIndex) || charIndex < 0 || charIndex > 100_000) return null;
  if ((mode === 'exercise' || questionId !== undefined) && !validId(questionId)) return null;
  return { mode, sectionId, charIndex, ...(typeof questionId === 'string' ? { questionId } : {}) };
}

export function positionFor(item: VoiceItem, charIndex: number): VoicePosition | null {
  return parseVoicePosition({
    mode: item.mode, sectionId: item.id, charIndex,
    ...(item.mode === 'exercise' ? { questionId: item.id } : {}),
  });
}

// Offsets are UTF-16, as in Expo's boundary event and the website's saved position.
export function sentenceStart(text: string, charIndex: number): number {
  const index = Math.min(text.length, Math.max(0, Math.trunc(charIndex) || 0));
  let start = text.search(/\S/u);
  if (start < 0) return 0;
  for (const separator of text.matchAll(/(?:[.!?…]+[”’"'»“\])}]*|[\r\n]+)\s*/gu)) {
    const next = separator.index + separator[0].length;
    if (next > index || next === text.length) break;
    start = next;
  }
  return start;
}

const beginning = (index = 0): VoiceCursor => ({ index, charIndex: 0 });

export function resumeCursor(items: readonly VoiceItem[], saved: VoicePosition | null): VoiceCursor | null {
  if (!saved) return null;
  const id = saved.mode === 'exercise' ? saved.questionId : saved.sectionId;
  const index = items.findIndex(item => item.mode === saved.mode && item.id === id);
  if (index < 0) return null;
  const { text } = items[index];
  if (saved.charIndex < text.length) return { index, charIndex: sentenceStart(text, saved.charIndex) };
  return index + 1 < items.length ? beginning(index + 1) : null;
}

export const SAVE_INTERVAL_MS = 4_000;

export function shouldSave(lastSavedAt: number, now: number, immediate = false): boolean {
  return immediate || now - lastSavedAt >= SAVE_INTERVAL_MS;
}

export type Playback =
  | { status: 'idle' }
  | { status: 'speaking' | 'paused' | 'stopped' | 'finished' | 'failed'; cursor: VoiceCursor; headingPending: boolean };

export const idle: Playback = { status: 'idle' };

type PlaybackEvent =
  | { type: 'play'; saved: VoicePosition | null }
  | { type: 'boundary'; charIndex: number }
  | { type: 'done'; end: number | null }
  | { type: 'pause' | 'stop' | 'fail' };

export function reducePlayback(state: Playback, event: PlaybackEvent, items: readonly VoiceItem[]): Playback {
  if (event.type === 'play') {
    if (state.status === 'speaking' || items.length === 0) return state;
    if (state.status === 'paused') {
      const { index, charIndex } = state.cursor;
      return {
        ...state, status: 'speaking',
        cursor: { index, charIndex: sentenceStart(items[index].text, charIndex) },
      };
    }
    const resumed = resumeCursor(items, event.saved);
    const cursor = resumed ?? beginning();
    const insideSection = resumed && event.saved?.sectionId === items[cursor.index].id && event.saved.charIndex > 0;
    return { status: 'speaking', cursor, headingPending: !insideSection };
  }
  if (event.type === 'stop' && state.status === 'paused') return { ...state, status: 'stopped' };
  if (state.status !== 'speaking') return state;

  const { cursor } = state;
  switch (event.type) {
    case 'pause': return { ...state, status: 'paused' };
    case 'stop': return { ...state, status: 'stopped' };
    case 'fail': return { ...state, status: 'failed' };
    case 'boundary': {
      const { charIndex } = event;
      if (!Number.isInteger(charIndex) || charIndex <= cursor.charIndex || charIndex >= items[cursor.index].text.length) return state;
      return { ...state, cursor: { ...cursor, charIndex } };
    }
    case 'done':
      if (event.end === null) return { ...state, headingPending: false };
      if (event.end < items[cursor.index].text.length) {
        return { ...state, cursor: { ...cursor, charIndex: event.end }, headingPending: false };
      }
      return cursor.index + 1 < items.length
        ? { status: 'speaking', cursor: beginning(cursor.index + 1), headingPending: true }
        : { status: 'finished', cursor: { ...cursor, charIndex: event.end }, headingPending: false };
  }
}

export type Utterance = { text: string; start: number; end: number | null };

export function nextUtterance(items: readonly VoiceItem[], state: Playback, maxLength: number): Utterance | null {
  if (state.status !== 'speaking') return null;
  const { index, charIndex: start } = state.cursor;
  const { heading, text } = items[index];
  if (state.headingPending && heading) return { text: heading, start: 0, end: null };

  // A short chunk bounds how much will replay on engines that don't report word boundaries.
  let end = Math.min(text.length, start + Math.min(maxLength, 320));
  if (end < text.length) {
    const sentence = sentenceStart(text, end);
    const whitespace = text.slice(start, end).search(/\s+\S*$/u);
    if (sentence > start) end = sentence;
    else if (whitespace > 0) end = start + whitespace;
    else if (/[\uDC00-\uDFFF]/u.test(text[end])) end--;
  }
  return { text: text.slice(start, end), start, end };
}
