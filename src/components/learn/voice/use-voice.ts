import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { VoiceCommand, VoiceItem, VoicePosition } from "@/lib/learn/api";
import { pickVoice, sentenceStart } from "@/lib/learn/voice";
import { useVoicePosition } from "./use-voice-position";

function synthesis() {
  if (typeof window === "undefined" || typeof window.SpeechSynthesisUtterance !== "function") return undefined;
  return window.speechSynthesis;
}

function subscribe(listener: () => void) {
  const engine = synthesis();
  engine?.addEventListener("voiceschanged", listener);
  return () => engine?.removeEventListener("voiceschanged", listener);
}

function voiceAvailability(lang: Lang) {
  const engine = synthesis();
  if (!engine) return "unsupported";
  const voices = engine.getVoices();
  if (pickVoice(voices, lang)) return "preferred";
  return lang === "bg" && pickVoice(voices, "en") ? "english" : "unavailable";
}

function positionFor(item: VoiceItem, charIndex = 0): VoicePosition {
  return {
    mode: item.mode,
    sectionId: item.id,
    charIndex,
    ...(item.mode === "exercise" ? { questionId: item.id } : {}),
  };
}

function matches(position: VoicePosition, item: VoiceItem) {
  return position.mode === item.mode
    && (position.mode === "exercise" ? position.questionId : position.sectionId) === item.id;
}

export function useVoice({ lessonId, lang, item, onCommand, onResume }: {
  lessonId: string;
  lang: Lang;
  item: VoiceItem;
  onCommand: (command: VoiceCommand) => void;
  onResume?: (position: VoicePosition) => void;
}) {
  const availability = useSyncExternalStore(subscribe, () => voiceAvailability(lang), () => "loading");
  const [playing, setPlaying] = useState(false);
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const cursor = useRef<VoicePosition | null>(null);
  const previousItem = useRef<VoiceItem | null>(null);
  const pendingResume = useRef<VoicePosition | null>(null);
  const { saved, dismissSaved, checkpoint } = useVoicePosition(lessonId);

  function cancel() {
    if (!active.current) return;
    active.current = null;
    synthesis()?.cancel();
  }

  function speak(offset: number) {
    cancel();
    const engine = synthesis();
    const voices = engine?.getVoices() ?? [];
    const voice = pickVoice(voices, lang) ?? (lang === "bg" ? pickVoice(voices, "en") : null);
    const text = item.text.slice(offset);
    if (!engine || !voice || !text.trim()) {
      setPlaying(false);
      return;
    }

    cursor.current = positionFor(item, offset);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.onboundary = ({ charIndex }) => {
      if (active.current === utterance && Number.isInteger(charIndex) && charIndex >= 0 && charIndex <= text.length) {
        cursor.current = positionFor(item, offset + charIndex);
      }
    };
    utterance.onend = () => {
      if (active.current !== utterance) return;
      active.current = null;
      cursor.current = positionFor(item, item.text.length);
      setPlaying(false);
    };
    utterance.onerror = () => {
      if (active.current !== utterance) return;
      active.current = null;
      setPlaying(false);
    };
    active.current = utterance;
    setPlaying(true);
    engine.speak(utterance);
  }

  function command(command: VoiceCommand) {
    switch (command.type) {
      case "pause":
        cancel();
        setPlaying(false);
        if (cursor.current) checkpoint(cursor.current);
        break;
      case "continue":
        if (!active.current) {
          const position = cursor.current;
          const offset = position && matches(position, item) && position.charIndex < item.text.length ? position.charIndex : 0;
          speak(offset);
        }
        break;
      case "repeat":
        speak(0);
        break;
    }
    onCommand(command);
  }

  function resume() {
    if (!saved) return;
    dismissSaved();
    if (matches(saved, item)) {
      onResume?.(saved);
      speak(sentenceStart(item.text, saved.charIndex));
    } else if (onResume) {
      pendingResume.current = saved;
      onResume(saved);
    }
  }

  const changeItem = useEffectEvent(() => {
    const previous = previousItem.current;
    previousItem.current = item;
    if (!previous || (previous.id === item.id && previous.mode === item.mode)) return;

    const jump = pendingResume.current;
    pendingResume.current = null;
    if (jump && matches(jump, item)) {
      speak(sentenceStart(item.text, jump.charIndex));
      return;
    }

    const wasPlaying = active.current !== null;
    checkpoint(cursor.current ?? positionFor(previous));
    cursor.current = positionFor(item);
    if (wasPlaying) speak(0);
  });
  useEffect(() => {
    changeItem();
  }, [item.id, item.mode]);

  const saveNow = useEffectEvent(() => {
    if (cursor.current) checkpoint(cursor.current, true);
  });
  const stopOnUnmount = useEffectEvent(cancel);
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") saveNow();
    };
    const onPageHide = () => saveNow();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      saveNow();
      stopOnUnmount();
    };
  }, []);

  const resumeAvailable = Boolean(saved && (onResume || matches(saved, item)));
  const canPlay = availability === "preferred" || availability === "english";
  return { availability, playing, command, resume, resumeAvailable, canPlay };
}
