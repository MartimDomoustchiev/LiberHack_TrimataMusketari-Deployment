import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { VoiceCommand } from "@/lib/learn/api";
import { parseCommand, SPEECH_LOCALE } from "@/lib/learn/voice";

type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }>;
};

type Recognition = {
  lang: string;
  continuous: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  abort: () => void;
};

type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

function recognitionConstructor() {
  if (typeof window === "undefined") return undefined;
  const browser = window as RecognitionWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

const subscribe = () => () => {};
const supportsRecognition = () => Boolean(recognitionConstructor());

export function useVoiceCommands(lang: Lang, onCommand: (command: VoiceCommand) => void) {
  const supported = useSyncExternalStore(subscribe, supportsRecognition, () => false);
  const [listening, setListening] = useState(false);
  const [microphoneError, setMicrophoneError] = useState(false);
  const [heard, setHeard] = useState<VoiceCommand | null>(null);
  const active = useRef<Recognition | null>(null);
  const commandHandler = useRef(onCommand);
  useEffect(() => {
    commandHandler.current = onCommand;
  }, [onCommand]);

  function stop() {
    const current = active.current;
    active.current = null;
    if (!current) return;
    current.onend = current.onerror = current.onresult = null;
    current.abort();
    setListening(false);
  }

  const close = useEffectEvent(stop);
  useEffect(() => {
    window.addEventListener("pagehide", close);
    return () => {
      window.removeEventListener("pagehide", close);
      close();
    };
  }, [lang]);

  function toggleMicrophone() {
    const Constructor = recognitionConstructor();
    if (!Constructor) return;
    if (active.current) {
      stop();
      return;
    }

    try {
      const recognition = new Constructor();
      recognition.lang = SPEECH_LOCALE[lang];
      recognition.continuous = true;
      recognition.onresult = (event) => {
        if (active.current !== recognition) return;
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result.isFinal || !result[0]) continue;
          const command = parseCommand(result[0].transcript, lang);
          if (!command) continue;
          setHeard(command);
          commandHandler.current(command);
        }
      };
      recognition.onerror = (event) => {
        if (active.current !== recognition) return;
        stop();
        if (event.error !== "no-speech" && event.error !== "aborted") setMicrophoneError(true);
      };
      recognition.onend = () => {
        if (active.current !== recognition) return;
        active.current = null;
        setListening(false);
      };
      active.current = recognition;
      setMicrophoneError(false);
      recognition.start();
      setListening(true);
    } catch {
      stop();
      setMicrophoneError(true);
    }
  }

  return { supported, listening, microphoneError, heard, toggleMicrophone };
}
