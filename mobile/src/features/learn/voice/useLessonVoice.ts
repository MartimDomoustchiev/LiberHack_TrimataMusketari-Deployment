import { useIsFocused } from 'expo-router';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Language } from '@/lib/i18n';
import type { OpenedLesson } from '../model';
import { loadLessonLanguage, loadPosition, savePosition } from './api';
import {
  idle, lessonVoiceItems, nextUtterance, pickVoice, positionFor, questionVoiceItem,
  reducePlayback, resumeCursor, shouldSave, voiceLocale,
  type DeviceVoice, type Playback, type VoiceCursor, type VoiceItem, type VoicePosition,
} from './model';

export type VoiceLesson = OpenedLesson & { lang?: Language };
export type VoiceQuestion = OpenedLesson['questions'][number] & { id?: string };

type SpeechAdapter = {
  maxSpeechInputLength: number;
  getAvailableVoicesAsync(): Promise<readonly DeviceVoice[]>;
  stop(): Promise<void>;
  speak(text: string, options: {
    voice: string; language: string;
    onBoundary(event: { charIndex: number }): void;
    onDone(): void;
    onError(): void;
    onStopped(): void;
  }): void;
};

export function createPlayer(
  items: readonly VoiceItem[], speech: SpeechAdapter, stopping: { current: Promise<void> },
  publish: (state: Playback) => void, save: (position: VoicePosition) => void,
) {
  let state: Playback = idle;
  let active: symbol | null = null;
  let savedAt = -Infinity;

  function move(event: Parameters<typeof reducePlayback>[1], notify = true) {
    const before = state;
    state = reducePlayback(state, event, items);
    const sectionChanged = before.status !== 'idle' && state.status !== 'idle' && before.cursor.index !== state.cursor.index;
    if (notify && (before.status !== state.status || sectionChanged)) publish(state);
  }

  function checkpoint({ index, charIndex }: VoiceCursor, immediate = false) {
    const now = Date.now();
    if (!shouldSave(savedAt, now, immediate)) return;
    const position = positionFor(items[index], charIndex);
    if (position) {
      savedAt = now;
      save(position);
    }
  }

  function speak(voice: DeviceVoice) {
    const utterance = nextUtterance(items, state, speech.maxSpeechInputLength);
    if (!utterance || state.status !== 'speaking') return;
    const { index } = state.cursor;
    const token = Symbol();
    active = token;
    function interrupted(type: 'stop' | 'fail') {
      if (active !== token || state.status !== 'speaking') return;
      active = null;
      checkpoint(state.cursor, true);
      move({ type });
    }
    try {
      speech.speak(utterance.text, {
        voice: voice.identifier,
        language: voiceLocale(voice.language),
        onBoundary: ({ charIndex }) => {
          if (active !== token || utterance.end === null || charIndex < 0 || charIndex >= utterance.text.length) return;
          const before = state;
          move({ type: 'boundary', charIndex: utterance.start + charIndex });
          if (state !== before && state.status === 'speaking') checkpoint(state.cursor);
        },
        onDone: () => {
          if (active !== token) return;
          active = null;
          move({ type: 'done', end: utterance.end });
          if (utterance.end !== null) {
            checkpoint({ index, charIndex: utterance.end }, utterance.end === items[index].text.length);
          }
          speak(voice);
        },
        onError: () => interrupted('fail'),
        onStopped: () => interrupted('stop'),
      });
    } catch {
      interrupted('fail');
    }
  }

  return {
    async play(voice: DeviceVoice, position: VoicePosition | null) {
      if (state.status === 'speaking') return;
      move({ type: 'play', saved: position });
      const token = Symbol();
      active = token;
      // The previous stop may still be crossing the native bridge when Continue is tapped.
      await stopping.current;
      if (active === token) speak(voice);
    },
    halt(type: 'pause' | 'stop', notify = true) {
      if (state.status === 'idle') return;
      if (state.status === 'speaking') {
        active = null;
        stopping.current = speech.stop().catch(() => {});
      }
      checkpoint(state.cursor, true);
      move({ type }, notify);
    },
  };
}

export function useLessonVoice(
  lesson: VoiceLesson, question: VoiceQuestion | undefined, questionIndex: number, language: Language,
  speech: SpeechAdapter = Speech,
) {
  const focused = useIsFocused();
  const [saved, setSaved] = useState<VoicePosition | null>(null);
  const [settings, setSettings] = useState<{ lang: Language | null; voices: readonly DeviceVoice[] | null }>();
  const player = useRef<ReturnType<typeof createPlayer> | null>(null);
  const stopping = useRef(Promise.resolve());
  const opening = useRef<Promise<[Language | null, readonly DeviceVoice[] | null, Awaited<ReturnType<typeof loadPosition>>]> | null>(null);
  const writes = useRef<{ pending: VoicePosition | null; running: boolean; lastWritten: string | null }>({
    pending: null, running: false, lastWritten: null,
  });

  const lang = settings?.lang;
  const items = useMemo(() => {
    if (!question) return lessonVoiceItems(lesson.sections);
    return lang ? [questionVoiceItem(question, questionIndex, lang)] : [];
  }, [lang, lesson.sections, question, questionIndex]);
  const scope = useMemo(() => ({ items, focused, speech }), [items, focused, speech]);
  const [snapshot, setSnapshot] = useState<{ scope: typeof scope; playback: Playback }>();
  const playback = snapshot?.scope === scope ? snapshot.playback : idle;

  useEffect(() => {
    let current = true;
    // VoiceBar stays mounted as the lesson moves from reading into exercise.
    opening.current ??= Promise.all([
      lesson.lang ? Promise.resolve(lesson.lang) : loadLessonLanguage(lesson.id),
      speech.getAvailableVoicesAsync().catch(() => null),
      loadPosition(lesson.id, language),
    ]);
    void opening.current.then(([lang, voices, position]) => {
      if (!current) return;
      if (position.kind === 'ok') setSaved(position.value);
      setSettings({ lang, voices });
    });
    return () => { current = false; };
  }, [language, lesson.id, lesson.lang, speech]);

  const checkpoint = useCallback((position: VoicePosition) => {
    setSaved(position);
    const queue = writes.current;
    queue.pending = position;
    if (queue.running) return;
    queue.running = true;
    // Serialize writes so a slower boundary save can't overwrite a more recent pause or stop.
    void (async () => {
      while (queue.pending) {
        const next = queue.pending;
        queue.pending = null;
        const key = JSON.stringify(next);
        if (key === queue.lastWritten) continue;
        const result = await savePosition(lesson.id, next, language).catch(() => null);
        if (result?.kind === 'ok') queue.lastWritten = key;
        else queue.lastWritten = null;
      }
      queue.running = false;
    })();
  }, [language, lesson.id]);

  useLayoutEffect(() => {
    if (!scope.focused || scope.items.length === 0) return;
    const current = createPlayer(scope.items, scope.speech, stopping, playback => {
      setSnapshot({ scope, playback });
    }, checkpoint);
    player.current = current;
    const appState = AppState.addEventListener('change', next => {
      if (next !== 'active') current.halt('stop');
    });
    return () => {
      appState.remove();
      player.current = null;
      current.halt('stop', false);
    };
  }, [checkpoint, scope]);

  const voices = settings?.voices;
  const preferred = lang && voices ? pickVoice(voices, lang) : null;
  const english = lang === 'bg' && voices ? pickVoice(voices, 'en') : null;
  const fallback = lang === 'bg' && !preferred && voices ? english ?? voices[0] : undefined;
  const voice = preferred ?? fallback;
  return {
    status: playback.status,
    heading: playback.status === 'speaking' ? items[playback.cursor.index]?.heading : undefined,
    hasResume: resumeCursor(items, saved) !== null,
    unavailable: Boolean(settings && (!lang || !voices)),
    missing: lang && voices && !preferred ? lang : null,
    fallback: fallback ? (english ? 'en' : 'other') : null,
    canPlay: Boolean(voice && items.length > 0 && focused),
    play: () => {
      if (voice && (!AppState.currentState || AppState.currentState === 'active')) void player.current?.play(voice, saved);
    },
    pause: () => player.current?.halt('pause'),
    stop: () => player.current?.halt('stop'),
  };
}
