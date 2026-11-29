import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { VoiceCommand, VoiceItem, VoicePosition } from "@/lib/learn/api";
import { pickVoice, sentenceStart } from "@/lib/learn/voice";
import { wavFromPcm } from "@/lib/learn/speech";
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

/**
 * Read-aloud audio from the server (for devices with no voice of their own). Kept for this page, so a pause, a resume
 * or a repeat of the same text costs no second call. Only the last few texts stay; older object URLs are released.
 */
const serverAudio = new Map<string, Promise<string>>();
const SERVER_AUDIO_KEPT = 20;

/** One audio element for the read-aloud. Safari plays media only when its first play() comes from a tap, so it is unlocked there. */
let player: HTMLAudioElement | null = null;
let silence: string | null = null;
function unlockPlayer(): HTMLAudioElement {
  if (!player) player = new Audio();
  if (!player.src) {
    // a tenth of a second of silence: started inside the tap, so later plays of the real audio are allowed
    silence ??= `data:audio/wav;base64,${btoa(String.fromCharCode(...wavFromPcm(new Uint8Array(4800))))}`;
    player.src = silence;
    void player.play().catch(() => undefined);
  }
  return player;
}

function readAloud(text: string): Promise<string> {
  const known = serverAudio.get(text);
  if (known) return known;
  const load = fetch("/api/learn/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  }).then(async (response) => {
    if (!response.ok) throw new Error(`speech ${response.status}`);
    return URL.createObjectURL(await response.blob());
  });
  serverAudio.set(text, load);
  load.catch(() => serverAudio.delete(text));
  if (serverAudio.size > SERVER_AUDIO_KEPT) {
    const oldest = serverAudio.keys().next().value;
    if (oldest !== undefined) {
      void serverAudio.get(oldest)?.then((url) => URL.revokeObjectURL(url), () => undefined);
      serverAudio.delete(oldest);
    }
  }
  return load;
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
  const [loading, setLoading] = useState(false);
  const [remoteError, setRemoteError] = useState(false);
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const remote = useRef<HTMLAudioElement | null>(null);
  /** Bumped on every stop: a server answer that arrives after a stop is dropped. */
  const remoteTurn = useRef(0);
  const cursor = useRef<VoicePosition | null>(null);
  const previousItem = useRef<VoiceItem | null>(null);
  const pendingResume = useRef<VoicePosition | null>(null);
  const { saved, dismissSaved, checkpoint } = useVoicePosition(lessonId);

  function stopRemote() {
    remoteTurn.current += 1;
    setLoading(false);
    player?.pause();
    remote.current = null;
  }

  function cancel() {
    stopRemote();
    if (!active.current) return;
    active.current = null;
    synthesis()?.cancel();
  }

  /** No voice on this device: the server reads the text (Gemini), and the audio plays here. */
  function speakRemote(offset: number) {
    stopRemote();
    const text = item.text.slice(offset);
    if (!text.trim()) {
      setPlaying(false);
      return;
    }
    cursor.current = positionFor(item, offset);
    const turn = remoteTurn.current;
    // unlocked here, inside the tap; the real audio is put into the same element once the server answers
    const audio = unlockPlayer();
    setRemoteError(false);
    setLoading(true);
    setPlaying(true);
    readAloud(text)
      .then((url) => {
        if (turn !== remoteTurn.current) return undefined;
        setLoading(false);
        audio.src = url;
        remote.current = audio;
        audio.ontimeupdate = () => {
          if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
          const done = Math.min(text.length, Math.floor((audio.currentTime / audio.duration) * text.length));
          cursor.current = positionFor(item, offset + done);
        };
        audio.onended = () => {
          if (remote.current !== audio) return;
          remote.current = null;
          cursor.current = positionFor(item, item.text.length);
          setPlaying(false);
        };
        return audio.play();
      })
      .catch(() => {
        if (turn !== remoteTurn.current) return;
        setLoading(false);
        setRemoteError(true);
        setPlaying(false);
      });
  }

  function speak(offset: number) {
    cancel();
    const engine = synthesis();
    const voice = pickVoice(engine?.getVoices() ?? [], lang);
    if (!engine || !voice) {
      speakRemote(offset);
      return;
    }
    const text = item.text.slice(offset);
    if (!text.trim()) {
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
        if (!active.current && !playing) {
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

    const wasPlaying = playing || active.current !== null;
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
  return { availability, playing, loading, remoteError, command, resume, resumeAvailable };
}
