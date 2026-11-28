import { useEffect, useState, useSyncExternalStore } from "react";
import {
  createInterviewVoice,
  SERVER_DICTATION_STATE,
  SERVER_READER_STATE,
  type Question,
  type RecognitionAdapter,
  type SynthAdapter,
} from "@/lib/coach/interview-voice";
import type { Lang } from "@/lib/i18n/dictionaries";

/*
 * Real browser adapters for the interview voice, and the hook that mounts them. All the behaviour is in
 * `src/lib/coach/interview-voice.ts`; this file only touches `window`. Both adapters take the window as
 * a parameter so tests can hand them a fake one.
 */

type SynthWindow = {
  speechSynthesis?: {
    getVoices(): SpeechSynthesisVoice[];
    speak(utterance: SpeechSynthesisUtterance): void;
    cancel(): void;
    addEventListener(type: "voiceschanged", listener: () => void): void;
    removeEventListener(type: "voiceschanged", listener: () => void): void;
  };
  SpeechSynthesisUtterance?: new (text: string) => SpeechSynthesisUtterance;
};

type RecognitionResult = { isFinal: boolean; 0?: { transcript: string } };
type RecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionWindow = {
  SpeechRecognition?: new () => RecognitionInstance;
  webkitSpeechRecognition?: new () => RecognitionInstance;
};

const currentWindow = () => (typeof window === "undefined" ? undefined : (window as Window & RecognitionWindow));

export function browserSynth(win: SynthWindow | undefined = currentWindow()): SynthAdapter<SpeechSynthesisVoice> | null {
  const engine = win?.speechSynthesis;
  const Utterance = win?.SpeechSynthesisUtterance;
  if (!engine || typeof Utterance !== "function") return null;

  // Some browsers drop an utterance nothing refers to before it ends, and then never report its end.
  let speaking: SpeechSynthesisUtterance | null = null;
  return {
    getVoices: () => engine.getVoices(),
    speak(text, voice, on) {
      const utterance = new Utterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.onboundary = ({ charIndex }) => on.boundary(charIndex);
      utterance.onend = () => {
        if (speaking === utterance) speaking = null;
        on.end();
      };
      utterance.onerror = () => {
        if (speaking === utterance) speaking = null;
        on.error();
      };
      speaking = utterance;
      engine.speak(utterance);
    },
    cancel: () => engine.cancel(),
    onVoicesChanged(listener) {
      engine.addEventListener("voiceschanged", listener);
      return () => engine.removeEventListener("voiceschanged", listener);
    },
  };
}

export function browserRecognition(win: RecognitionWindow | undefined = currentWindow()): RecognitionAdapter | null {
  const Recognition = win?.SpeechRecognition ?? win?.webkitSpeechRecognition;
  if (typeof Recognition !== "function") return null;

  return {
    start(locale, on) {
      const recognition = new Recognition();
      recognition.lang = locale;
      // One phrase at a time: the browser ends the session itself after a pause in speech.
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onresult = ({ resultIndex, results }) => {
        for (let i = resultIndex; i < results.length; i += 1) {
          const heard = results[i];
          if (heard.isFinal && heard[0]) on.result(heard[0].transcript);
        }
      };
      recognition.onerror = ({ error }) => on.error(error);
      recognition.onend = () => on.end();
      recognition.start();
      return {
        stop: () => recognition.stop(),
        abort() {
          recognition.onresult = recognition.onerror = recognition.onend = null;
          recognition.abort();
        },
      };
    },
  };
}

export type InterviewVoiceOptions = {
  /** The interview's language: the page language, which is also the language of its questions. */
  lang: Lang;
  question: Question | null;
  /** The answer is being sent. */
  locked: boolean;
  /** The answer box cannot be edited (preview), so dictation has nowhere to go. */
  readOnly?: boolean;
  value: string;
  onChange: (value: string) => void;
};

/** Read the interviewer's question aloud and dictate the answer. Both are off until the learner turns them on. */
export function useInterviewVoice({ lang, question, locked, readOnly = false, value, onChange }: InterviewVoiceOptions) {
  const [voice] = useState(() => createInterviewVoice({ synth: browserSynth(), recognition: browserRecognition() }));
  const read = useSyncExternalStore(voice.reader.subscribe, voice.reader.getSnapshot, () => SERVER_READER_STATE);
  const dictation = useSyncExternalStore(voice.dictation.subscribe, voice.dictation.getSnapshot, () => SERVER_DICTATION_STATE);

  const questionId = question?.id;
  const questionText = question?.text;
  useEffect(() => {
    voice.sync({
      lang,
      question: questionId === undefined || questionText === undefined ? null : { id: questionId, text: questionText },
      locked,
      readOnly,
      answer: { value, onChange },
    });
  }, [voice, lang, questionId, questionText, locked, readOnly, value, onChange]);

  useEffect(() => {
    const stop = () => voice.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, [voice]);

  return {
    read,
    dictation,
    setReadAloud: voice.reader.setEnabled,
    readAgain: voice.reader.readAgain,
    pauseReading: voice.reader.pause,
    resumeReading: voice.reader.resume,
    toggleDictation: voice.dictation.toggle,
    /** Silence both parts, for example when the answer is sent. */
    stop: voice.stop,
  };
}

export type InterviewVoice = ReturnType<typeof useInterviewVoice>;
