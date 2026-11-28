import type { InterviewTurn } from "@/lib/contracts/interview";
import type { Lang } from "@/lib/i18n/dictionaries";
import { pickVoice, SPEECH_LOCALE } from "@/lib/learn/voice";
import { INTERVIEW_ANSWER_LIMIT } from "./interview";

/*
 * Voice for the chapter interview, without any browser API. The two parts (read the question aloud,
 * dictate the answer) are small controllers over injected adapters, so tests can fake the browser.
 * `use-interview-voice.ts` supplies the real adapters and the React glue.
 */

export type Question = { id: number; text: string };
export type VoiceLike = { lang: string };
export type VoiceAvailability = "preferred" | "english" | "unavailable";
export type DictationNotice = "denied" | "no-speech" | "no-microphone" | "error" | "full";

export type SynthAdapter<V extends VoiceLike = VoiceLike> = {
  getVoices(): readonly V[];
  speak(
    text: string,
    voice: V,
    on: { boundary(charIndex: number): void; end(): void; error(): void },
  ): void;
  cancel(): void;
  /** Called when the browser finishes loading its voice list. Returns the unsubscribe function. */
  onVoicesChanged(listener: () => void): () => void;
};

export type RecognitionSession = {
  /** Finish listening but still deliver what was already heard. */
  stop(): void;
  /** Drop everything: no result, error or end event may reach us afterwards. */
  abort(): void;
};

export type RecognitionAdapter = {
  /** Throws when the browser refuses to start. `result` receives final transcripts only. */
  start(
    locale: string,
    on: { result(transcript: string): void; error(code: string): void; end(): void },
  ): RecognitionSession;
};

/* ------------------------------------------------------------------ pure helpers */

/** The question the learner is being asked now: the last turn, when it is the interviewer's. */
export function latestQuestion(transcript: readonly InterviewTurn[] | undefined): Question | null {
  if (!transcript) return null;
  const last = transcript.at(-1);
  // The index identifies a question, not its text: the interviewer may repeat itself.
  return last?.role === "interviewer" && last.content.trim() ? { id: transcript.length, text: last.content } : null;
}

/** Use the interview's language voice; Bulgarian falls back to an English voice, like the lesson player. */
export function chooseVoice<V extends VoiceLike>(
  voices: readonly V[],
  lang: Lang,
): { voice: V | null; availability: VoiceAvailability } {
  const preferred = pickVoice(voices, lang);
  if (preferred) return { voice: preferred, availability: "preferred" };
  const english = lang === "bg" ? pickVoice(voices, "en") : null;
  return english ? { voice: english, availability: "english" } : { voice: null, availability: "unavailable" };
}

/**
 * Add dictated words to the typed answer without passing the limit. Only whole words are added (a word
 * cut in half is worse than a missing one) and typed text is never shortened. `clipped` tells that some
 * of what was heard did not fit.
 */
export function appendDictation(
  typed: string,
  heard: string,
  limit: number = INTERVIEW_ANSWER_LIMIT,
): { text: string; clipped: boolean } {
  const words = heard.split(/\s+/).filter(Boolean);
  const glue = typed === "" || /\s$/.test(typed) ? "" : " ";
  let added = "";
  for (const word of words) {
    const next = added ? `${added} ${word}` : word;
    if (typed.length + glue.length + next.length > limit) {
      return { text: added ? typed + glue + added : typed, clipped: true };
    }
    added = next;
  }
  return { text: added ? typed + glue + added : typed, clipped: false };
}

/** Map a SpeechRecognition error code to what the learner is told. Our own abort says nothing. */
export function recognitionNotice(code: string): DictationNotice | null {
  switch (code) {
    case "aborted":
      return null;
    case "no-speech":
      return "no-speech";
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    case "audio-capture":
      return "no-microphone";
    default:
      return "error";
  }
}

/* ------------------------------------------------------------------ small store */

function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    /** Replace the snapshot only when a field changed, so React does not render for nothing. */
    set(patch: Partial<T>) {
      const next = { ...state, ...patch };
      if ((Object.keys(next) as (keyof T)[]).every((key) => next[key] === state[key])) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void, onFirst?: () => void, onLast?: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) onFirst?.();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) onLast?.();
      };
    },
  };
}

/* ------------------------------------------------------------------ read the question aloud */

export type ReaderState = {
  /** False on the server and before the browser has been checked: show nothing yet. */
  ready: boolean;
  supported: boolean;
  /** The learner's switch. Nothing is spoken on its own until it is on. */
  enabled: boolean;
  status: "idle" | "speaking" | "paused";
  availability: VoiceAvailability;
  /** The language spoken, which names the missing voice in the notice. */
  lang: Lang;
  hasQuestion: boolean;
  /** The answer is being sent: reading is off limits until the next question. */
  locked: boolean;
};

export const SERVER_READER_STATE: ReaderState = {
  ready: false, supported: false, enabled: false, status: "idle",
  availability: "unavailable", lang: "en", hasQuestion: false, locked: false,
};

export function createReader<V extends VoiceLike>(synth: SynthAdapter<V> | null, options: { beforeSpeak?: () => void } = {}) {
  let lang: Lang = "en";
  let question: Question | null = null;
  let locked = false;
  // The newest question has not been read yet (it arrived, and reading is off or the answer is being sent).
  let unread = false;
  let activeRun = 0;
  let lastRun = 0;
  let cursor = 0;
  let detachVoices: (() => void) | undefined;

  const availability = () => chooseVoice(synth?.getVoices() ?? [], lang).availability;
  const store = createStore<ReaderState>({
    ready: true, supported: synth !== null, enabled: false, status: "idle",
    availability: availability(), lang, hasQuestion: false, locked: false,
  });
  const refresh = () => store.set({ availability: availability(), lang });

  function silence() {
    if (activeRun !== 0) synth?.cancel();
    activeRun = 0;
  }

  function stop() {
    silence();
    store.set({ status: "idle" });
  }

  function speak(offset: number) {
    options.beforeSpeak?.();
    silence();
    const text = question?.text.slice(offset) ?? "";
    const { voice } = chooseVoice(synth?.getVoices() ?? [], lang);
    if (!synth || !voice || !text.trim()) {
      store.set({ status: "idle" });
      return;
    }

    const run = ++lastRun;
    activeRun = run;
    cursor = offset;
    // Set before speaking: a browser may report the end of the speech synchronously.
    store.set({ status: "speaking" });
    const finish = () => {
      // A cancelled utterance still reports its end or an error later; only the current one counts.
      if (activeRun !== run) return;
      activeRun = 0;
      store.set({ status: "idle" });
    };
    synth.speak(text, voice, {
      boundary: (charIndex) => {
        if (activeRun === run && Number.isInteger(charIndex) && charIndex >= 0 && charIndex <= text.length) {
          cursor = offset + charIndex;
        }
      },
      end: finish,
      error: finish,
    });
  }

  function readNewQuestion() {
    if (!unread || !question || locked || !store.get().enabled) return;
    unread = false;
    speak(0);
  }

  return {
    subscribe: (listener: () => void) =>
      store.subscribe(listener, () => {
        detachVoices = synth?.onVoicesChanged(refresh);
        refresh();
      }, () => {
        detachVoices?.();
        detachVoices = undefined;
      }),
    getSnapshot: store.get,

    /** Follow the page: language, the question on screen, and whether an answer is being sent. */
    sync(input: { lang: Lang; question: Question | null; locked: boolean }) {
      const changed = input.question?.id !== question?.id;
      lang = input.lang;
      question = input.question;
      locked = input.locked;
      if (locked) stop();
      if (changed) {
        stop();
        unread = question !== null;
      }
      store.set({ lang, availability: availability(), hasQuestion: question !== null, locked });
      readNewQuestion();
    },

    /** Turning reading on reads the question on screen, inside the learner's click. */
    setEnabled(on: boolean) {
      if (!synth || on === store.get().enabled) return;
      store.set({ enabled: on });
      if (!on) {
        stop();
      } else if (question && !locked) {
        unread = false;
        speak(0);
      }
    },

    readAgain() {
      if (question && !locked) {
        unread = false;
        speak(0);
      }
    },

    /** Pause cancels the speech and remembers the spot: some browsers cannot pause reliably. */
    pause() {
      if (activeRun === 0) return;
      silence();
      store.set({ status: "paused" });
    },

    resume() {
      if (store.get().status === "paused" && question && !locked) speak(cursor);
    },

    stop,
  };
}

/* ------------------------------------------------------------------ dictate the answer */

export type DictationState = {
  ready: boolean;
  supported: boolean;
  listening: boolean;
  notice: DictationNotice | null;
  /** The answer is being sent or cannot be edited. */
  locked: boolean;
};

export const SERVER_DICTATION_STATE: DictationState = {
  ready: false, supported: false, listening: false, notice: null, locked: false,
};

type Answer = { value: string; onChange: (value: string) => void };
type Listening = { handle: RecognitionSession | null; closing: boolean; heard: boolean };

export function createDictation(
  recognition: RecognitionAdapter | null,
  options: { limit?: number; beforeListen?: () => void } = {},
) {
  const limit = options.limit ?? INTERVIEW_ANSWER_LIMIT;
  let lang: Lang = "en";
  let answer: Answer = { value: "", onChange: () => {} };
  let current: Listening | null = null;
  const store = createStore<DictationState>({
    ready: true, supported: recognition !== null, listening: false, notice: null, locked: false,
  });

  /** Drop the current session. Its late results must not reach an answer the learner has sent. */
  function abort() {
    const session = current;
    current = null;
    session?.handle?.abort();
    store.set({ listening: false });
  }

  function start() {
    if (!recognition) return;
    // Nothing more fits (not even a space and one letter): say so instead of listening for nothing.
    if (appendDictation(answer.value, "x", limit).clipped) {
      store.set({ notice: "full" });
      return;
    }
    // The microphone would pick up the interviewer's voice.
    options.beforeListen?.();
    const session: Listening = { handle: null, closing: false, heard: false };
    // Set before starting: a browser may fire events synchronously.
    current = session;
    store.set({ listening: true, notice: null });
    try {
      session.handle = recognition.start(SPEECH_LOCALE[lang], {
        result(transcript) {
          if (current !== session) return;
          if (transcript.trim()) session.heard = true;
          const { text, clipped } = appendDictation(answer.value, transcript, limit);
          if (text !== answer.value) {
            answer.value = text;
            answer.onChange(text);
          }
          if (clipped) {
            abort();
            store.set({ notice: "full" });
          }
        },
        error(code) {
          if (current !== session) return;
          current = null;
          // Stopping before saying anything is not a problem worth a message.
          const notice = session.closing && code === "no-speech" ? null : recognitionNotice(code);
          store.set({ listening: false, notice });
        },
        end() {
          if (current !== session) return;
          current = null;
          // A silent end with no error: some browsers do not report "no-speech".
          store.set({ listening: false, notice: session.heard || session.closing ? null : "no-speech" });
        },
      });
    } catch {
      if (current === session) {
        current = null;
        store.set({ listening: false, notice: "error" });
      }
    }
  }

  function stop() {
    abort();
    store.set({ notice: null });
  }

  return {
    subscribe: (listener: () => void) => store.subscribe(listener),
    getSnapshot: store.get,

    sync(input: { lang: Lang; locked: boolean; answer: Answer }) {
      lang = input.lang;
      answer = input.answer;
      if (input.locked) stop();
      store.set({ locked: input.locked });
    },

    toggle() {
      if (!recognition || store.get().locked) return;
      if (current && !current.closing) {
        // Stopping by hand keeps what was already said: the final result may still be on its way.
        current.closing = true;
        store.set({ listening: false });
        current.handle?.stop();
        return;
      }
      if (current) abort();
      start();
    },

    stop,
  };
}

/* ------------------------------------------------------------------ both parts together */

/** The page's two voice parts, taking turns on the audio: speaking stops listening and the other way round. */
export function createInterviewVoice<V extends VoiceLike>(env: {
  synth: SynthAdapter<V> | null;
  recognition: RecognitionAdapter | null;
  limit?: number;
}) {
  const reader = createReader(env.synth, { beforeSpeak: () => dictation.stop() });
  const dictation: ReturnType<typeof createDictation> = createDictation(env.recognition, { limit: env.limit, beforeListen: () => reader.stop() });
  return {
    reader,
    dictation,
    sync(input: { lang: Lang; question: Question | null; locked: boolean; readOnly: boolean; answer: Answer }) {
      reader.sync({ lang: input.lang, question: input.question, locked: input.locked });
      dictation.sync({ lang: input.lang, locked: input.locked || input.readOnly, answer: input.answer });
    },
    /** Silence both: the answer is sent, or the page is left. */
    stop() {
      reader.stop();
      dictation.stop();
    },
  };
}

/* ------------------------------------------------------------------ what the controls show */

export type ReadAloudView = {
  visible: boolean;
  /** Say that reading is not available instead of showing controls that would do nothing. */
  unsupported: boolean;
  on: boolean;
  pause: "pause" | "continue" | null;
  readAgain: boolean;
  voiceNote: "missing" | "english" | null;
};

const HIDDEN_READ: ReadAloudView = {
  visible: false, unsupported: false, on: false, pause: null, readAgain: false, voiceNote: null,
};

export function readAloudView(state: ReaderState): ReadAloudView {
  if (!state.ready) return HIDDEN_READ;
  if (!state.supported) return { ...HIDDEN_READ, unsupported: true };
  const usable = state.availability !== "unavailable";
  const on = state.enabled;
  return {
    visible: true,
    unsupported: false,
    on,
    pause: !on ? null : state.status === "speaking" ? "pause" : state.status === "paused" ? "continue" : null,
    readAgain: on && usable && state.hasQuestion && !state.locked,
    // The notice appears when reading is on, not at page load: voices may still be loading then.
    voiceNote: !on || state.availability === "preferred" ? null : usable ? "english" : "missing",
  };
}

export type DictationView = {
  visible: boolean;
  unsupported: boolean;
  listening: boolean;
  disabled: boolean;
  notice: DictationNotice | null;
};

export function dictationView(state: DictationState): DictationView {
  if (!state.ready) return { visible: false, unsupported: false, listening: false, disabled: false, notice: null };
  if (!state.supported) return { visible: false, unsupported: true, listening: false, disabled: false, notice: null };
  return { visible: true, unsupported: false, listening: state.listening, disabled: state.locked, notice: state.notice };
}
