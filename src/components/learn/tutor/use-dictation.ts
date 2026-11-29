import { useState, useSyncExternalStore, useRef, useEffect } from "react";
import type { Lang } from "@/lib/i18n/dictionaries";
import { SPEECH_LOCALE } from "@/lib/learn/voice";

/** Dictation: the words said go into the message box as text (unlike voice commands, nothing here is an action). */
type DictationResult = { isFinal: boolean; 0?: { transcript: string } };
type DictationEvent = { resultIndex: number; results: ArrayLike<DictationResult> };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: DictationEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};
type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function constructor() {
  if (typeof window === "undefined") return undefined;
  const browser = window as RecognitionWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

const subscribe = () => () => {};

/** `onText` gets each finished phrase; the panel appends it to the message. */
export function useDictation(lang: Lang, onText: (text: string) => void) {
  const supported = useSyncExternalStore(subscribe, () => Boolean(constructor()), () => false);
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef<Recognition | null>(null);
  const textHandler = useRef(onText);
  useEffect(() => {
    textHandler.current = onText;
  }, [onText]);

  function stop() {
    const current = active.current;
    active.current = null;
    if (current) {
      current.onend = current.onerror = current.onresult = null;
      current.abort();
    }
    setListening(false);
  }

  useEffect(() => stop, []);

  function toggle() {
    const Ctor = constructor();
    if (!Ctor) return;
    if (active.current) {
      stop();
      return;
    }
    try {
      const recognition = new Ctor();
      recognition.lang = SPEECH_LOCALE[lang];
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        if (active.current !== recognition) return;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript.trim();
          if (result.isFinal && text) textHandler.current(text);
        }
      };
      recognition.onerror = (event) => {
        if (active.current !== recognition) return;
        stop();
        if (event.error !== "no-speech" && event.error !== "aborted") setFailed(true);
      };
      recognition.onend = () => {
        if (active.current !== recognition) return;
        active.current = null;
        setListening(false);
      };
      active.current = recognition;
      setFailed(false);
      recognition.start();
      setListening(true);
    } catch {
      stop();
      setFailed(true);
    }
  }

  return { supported, listening, failed, toggle, stop };
}
