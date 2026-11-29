"use client";

import { Mic, Pause, Play, RotateCcw } from "lucide-react";
import { btnGhost } from "@/components/ui";
import { DICTS, type Lang } from "@/lib/i18n/dictionaries";
import type { VoiceCommand, VoiceItem, VoicePosition } from "@/lib/learn/api";
import { useVoice } from "./use-voice";
import { useVoiceCommands } from "./use-voice-commands";

export type VoiceControlsProps = {
  lessonId: string;
  lang: Lang;
  /** The current section or question. When it changes during playback, voice reads the new item. */
  item: VoiceItem;
  /** Forward playback, navigation and answer commands to the player. */
  onCommand: (command: VoiceCommand) => void;
  /** Jump to the saved section or question when the learner chooses Resume. */
  onResume?: (position: VoicePosition) => void;
};

export function VoiceControls(props: VoiceControlsProps) {
  return <LessonVoiceControls key={props.lessonId} {...props} />;
}

function LessonVoiceControls(props: VoiceControlsProps) {
  const { item, lang } = props;
  const t = DICTS[lang].learn.voice;
  const voice = useVoice(props);
  const mic = useVoiceCommands(lang, voice.command);
  const PlaybackIcon = voice.playing ? Pause : Play;
  const unavailable = !item.text.trim();
  // without a voice of the device's own, the server reads the text (see use-voice.ts)
  const serverVoice = voice.availability !== "preferred" && voice.availability !== "loading";
  const heard = mic.heard?.type === "answer" ? t.command.answer(mic.heard.index)
    : mic.heard?.type === "truefalse" ? t.command[mic.heard.value ? "true" : "false"]
    : mic.heard ? t.command[mic.heard.type] : null;

  return (
    <div role="group" aria-label={t.controls} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btnGhost} disabled={unavailable && !voice.playing}
          onClick={() => voice.command({ type: voice.playing ? "pause" : "continue" })}>
          <PlaybackIcon size={16} aria-hidden="true" /> {voice.playing ? t.pause : t.play}
        </button>
        <button type="button" className={btnGhost} disabled={unavailable} onClick={() => voice.command({ type: "repeat" })}>
          <RotateCcw size={16} aria-hidden="true" /> {t.repeat}
        </button>
        {mic.supported && (
          <button type="button" className={`${btnGhost} aria-pressed:border-brand aria-pressed:bg-brand-soft`}
            aria-pressed={mic.listening} onClick={mic.toggleMicrophone}>
            <Mic size={16} aria-hidden="true" /> {t.microphone}
          </button>
        )}
        {voice.resumeAvailable && (
          <button type="button" className={btnGhost} onClick={voice.resume}>
            {t.resume}
          </button>
        )}
      </div>
      <div role="status" aria-live="polite" aria-atomic="true" className="text-sm text-muted">
        {serverVoice && <p>{t.aiVoice}</p>}
        {voice.loading && <p>{t.aiLoading}</p>}
        {voice.remoteError && <p>{t.aiBusy}</p>}
        {mic.microphoneError && <p>{t.microphoneError}</p>}
        {mic.listening && <p>{t.listening}</p>}
        {heard && <p>{t.heard(heard)}</p>}
      </div>
    </div>
  );
}
