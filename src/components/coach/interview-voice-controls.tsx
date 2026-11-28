"use client";

import { Mic, Pause, Play, RotateCcw } from "lucide-react";
import { btnGhost } from "@/components/ui";
import { INTERVIEW_ANSWER_LIMIT } from "@/lib/coach/interview";
import { dictationView, readAloudView, type DictationNotice } from "@/lib/coach/interview-voice";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { InterviewVoice } from "./use-interview-voice";

// A ghost button with a 44 px touch target; a pressed toggle gets the brand colour.
const control = `${btnGhost} min-h-11 aria-pressed:border-brand aria-pressed:bg-brand-soft`;

type Copy = (typeof coachCopy)["en"]["interview"]["voice"];

/** The switch and playback buttons for the interviewer's question. Shown next to the question. */
export function InterviewReadAloud({ voice, lang }: { voice: InterviewVoice; lang: Lang }) {
  const copy = coachCopy[lang].interview.voice;
  const view = readAloudView(voice.read);
  if (!view.visible && !view.unsupported) return null;

  const note = view.unsupported ? copy.noSpeech
    : view.voiceNote === "missing" ? missingVoice(copy, voice.read.lang)
    : view.voiceNote === "english" ? `${missingVoice(copy, voice.read.lang)} ${copy.englishVoice}`
    : null;

  return (
    <div>
      {view.visible && (
        <div role="group" aria-label={copy.readControls} className="flex flex-wrap items-center gap-2">
          <button type="button" className={`group ${control}`} aria-pressed={view.on}
            onClick={() => voice.setReadAloud(!view.on)}>
            <span aria-hidden="true"
              className="relative h-5 w-9 shrink-0 rounded-full bg-muted/40 transition-colors group-aria-pressed:bg-brand motion-reduce:transition-none">
              <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow-sm transition-transform group-aria-pressed:translate-x-4 motion-reduce:transition-none" />
            </span>
            {copy.readAloud}
          </button>
          {view.pause && (
            <button type="button" className={control}
              onClick={view.pause === "pause" ? voice.pauseReading : voice.resumeReading}>
              {view.pause === "pause" ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              {view.pause === "pause" ? copy.pause : copy.continue}
            </button>
          )}
          {view.readAgain && (
            <button type="button" className={control} onClick={voice.readAgain}>
              <RotateCcw size={16} aria-hidden="true" /> {copy.readAgain}
            </button>
          )}
        </div>
      )}
      <div role="status" aria-live="polite" aria-atomic="true" className="text-sm text-muted not-empty:mt-2">
        {note && <p>{note}</p>}
      </div>
    </div>
  );
}

/** The microphone button for the answer, with its listening state and the privacy line under it. */
export function InterviewDictation({ voice, lang }: { voice: InterviewVoice; lang: Lang }) {
  const copy = coachCopy[lang].interview.voice;
  const view = dictationView(voice.dictation);
  if (!view.visible && !view.unsupported) return null;

  return (
    <div className="mt-3">
      {view.visible && (
        <>
          <button type="button" className={control} aria-pressed={view.listening} disabled={view.disabled}
            onClick={voice.toggleDictation}>
            <Mic size={16} aria-hidden="true" /> {copy.dictate}
            {view.listening && (
              <span aria-hidden="true" className="size-2.5 rounded-full bg-brand animate-soft-pulse motion-reduce:animate-none" />
            )}
          </button>
          <p className="mt-1.5 text-xs text-muted">{copy.privacy}</p>
        </>
      )}
      <div role="status" aria-live="polite" aria-atomic="true" className="text-sm text-muted not-empty:mt-1.5">
        {view.unsupported && <p>{copy.dictationUnsupported}</p>}
        {view.listening && <p className="font-medium text-heading">{copy.listening}</p>}
        {view.notice && <p className="font-medium text-heading">{noticeText(copy, view.notice)}</p>}
      </div>
    </div>
  );
}

function missingVoice(copy: Copy, speechLang: Lang) {
  return speechLang === "bg" ? copy.noBulgarianVoice : copy.noEnglishVoice;
}

function noticeText(copy: Copy, notice: DictationNotice) {
  switch (notice) {
    case "denied": return copy.dictationDenied;
    case "no-speech": return copy.dictationNoSpeech;
    case "no-microphone": return copy.dictationNoMicrophone;
    case "full": return copy.dictationFull(INTERVIEW_ANSWER_LIMIT);
    case "error": return copy.dictationError;
  }
}
