import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { InterviewDictation, InterviewReadAloud } from "@/components/coach/interview-voice-controls";
import { browserRecognition, browserSynth, type InterviewVoice } from "@/components/coach/use-interview-voice";
import { INTERVIEW_ANSWER_LIMIT } from "@/lib/coach/interview";
import {
  appendDictation,
  chooseVoice,
  createDictation,
  createInterviewVoice,
  createReader,
  dictationView,
  latestQuestion,
  readAloudView,
  recognitionNotice,
  SERVER_DICTATION_STATE,
  SERVER_READER_STATE,
  type DictationNotice,
  type DictationState,
  type ReaderState,
  type RecognitionAdapter,
  type SynthAdapter,
} from "@/lib/coach/interview-voice";
import { coachCopy } from "@/lib/i18n/coach";
import type { Lang } from "@/lib/i18n/dictionaries";

/* ------------------------------------------------------------------ fakes */

type Voice = { lang: string; name: string };
const EN: Voice = { lang: "en-US", name: "English" };
const BG: Voice = { lang: "bg-BG", name: "Bulgarian" };

/** A speech engine that records what was spoken and lets the test play the browser's events. */
function fakeSynth(voices: Voice[] = [EN, BG]) {
  const spoken: { text: string; voice: Voice; on: Parameters<SynthAdapter<Voice>["speak"]>[2] }[] = [];
  const calls: string[] = [];
  const listeners = new Set<() => void>();
  const state = { voices };
  const adapter: SynthAdapter<Voice> = {
    getVoices: () => state.voices,
    speak: (text, voice, on) => {
      calls.push("speak");
      spoken.push({ text, voice, on });
    },
    cancel: () => calls.push("cancel"),
    onVoicesChanged: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    adapter, spoken, calls, listeners,
    last: () => spoken[spoken.length - 1],
    loadVoices(next: Voice[]) {
      state.voices = next;
      listeners.forEach((listener) => listener());
    },
  };
}

/** A recognizer that records sessions. It delivers events even after abort, to check the controller ignores them. */
function fakeRecognition(options: { throws?: boolean } = {}) {
  type Events = Parameters<RecognitionAdapter["start"]>[1];
  const sessions: { locale: string; on: Events; stops: number; aborts: number }[] = [];
  const adapter: RecognitionAdapter = {
    start(locale, on) {
      if (options.throws) throw new Error("already started");
      const session = { locale, on, stops: 0, aborts: 0 };
      sessions.push(session);
      return { stop: () => void (session.stops += 1), abort: () => void (session.aborts += 1) };
    },
  };
  return { adapter, sessions, last: () => sessions[sessions.length - 1] };
}

function answerBox(value = "") {
  const box = { value, changes: [] as string[] };
  return {
    box,
    binding: () => ({ value: box.value, onChange: (next: string) => { box.value = next; box.changes.push(next); } }),
  };
}

const QUESTION_1 = { id: 1, text: "Tell me about a bug you fixed. What was the cause?" };
const QUESTION_3 = { id: 3, text: "How would you test that fix?" };

/* ------------------------------------------------------------------ pure helpers */

describe("appendDictation", () => {
  it("adds the heard words after the typed text with one space and keeps what was typed", () => {
    expect(appendDictation("I fixed", "a  login\nbug ")).toEqual({ text: "I fixed a login bug", clipped: false });
    expect(appendDictation("", "hello world").text).toBe("hello world");
    expect(appendDictation("Line one\n", "line two").text).toBe("Line one\nline two");
    expect(appendDictation("typed ", "more").text).toBe("typed more");
  });

  it("ignores empty speech", () => {
    expect(appendDictation("typed", "   ")).toEqual({ text: "typed", clipped: false });
  });

  it("stops at the answer limit by default", () => {
    expect(INTERVIEW_ANSWER_LIMIT).toBe(1500);
    const typed = (length: number) => "x".repeat(length);
    // 1498 typed + " a" is exactly 1500 characters: it fits.
    const fits = appendDictation(typed(1498), "a");
    expect(fits.text).toBe(`${typed(1498)} a`);
    expect(fits.text).toHaveLength(1500);
    expect(fits.clipped).toBe(false);
    // 1499 typed: only the separator would fit, so nothing is added (no trailing space).
    expect(appendDictation(typed(1499), "a")).toEqual({ text: typed(1499), clipped: true });
    // 1500 typed: full.
    expect(appendDictation(typed(1500), "a")).toEqual({ text: typed(1500), clipped: true });
    // 1501 typed (pasted past the limit): typed text is never shortened.
    expect(appendDictation(typed(1501), "a")).toEqual({ text: typed(1501), clipped: true });
  });

  it("adds whole words only when the speech does not fully fit", () => {
    expect(appendDictation("abc", "hello world", 10)).toEqual({ text: "abc hello", clipped: true });
    expect(appendDictation("abc", "hello world", 15)).toEqual({ text: "abc hello world", clipped: false });
    expect(appendDictation("abc", "hello world", 14)).toEqual({ text: "abc hello", clipped: true });
    expect(appendDictation("abc", "extraordinary", 8)).toEqual({ text: "abc", clipped: true });
    const long = appendDictation("x".repeat(1400), "word ".repeat(100));
    expect(long.text.length).toBeLessThanOrEqual(1500);
    expect(long.text.startsWith("x".repeat(1400))).toBe(true);
    expect(long.clipped).toBe(true);
  });
});

describe("recognitionNotice", () => {
  it.each<[string, DictationNotice | null]>([
    ["not-allowed", "denied"], ["service-not-allowed", "denied"], ["no-speech", "no-speech"],
    ["audio-capture", "no-microphone"], ["aborted", null], ["network", "error"], ["language-not-supported", "error"],
    ["something-new", "error"],
  ])("maps %s", (code, notice) => {
    expect(recognitionNotice(code)).toBe(notice);
  });
});

describe("chooseVoice", () => {
  it("uses a voice for the language, then an English one for Bulgarian, then none", () => {
    expect(chooseVoice([EN, BG], "bg")).toEqual({ voice: BG, availability: "preferred" });
    expect(chooseVoice([EN], "bg")).toEqual({ voice: EN, availability: "english" });
    expect(chooseVoice([BG], "en")).toEqual({ voice: null, availability: "unavailable" });
    expect(chooseVoice([], "bg")).toEqual({ voice: null, availability: "unavailable" });
  });
});

describe("latestQuestion", () => {
  it("is the last turn when the interviewer asked it, identified by position", () => {
    const transcript = [
      { role: "interviewer" as const, content: "Same question?" },
      { role: "candidate" as const, content: "Answer" },
      { role: "interviewer" as const, content: "Same question?" },
    ];
    expect(latestQuestion(transcript)).toEqual({ id: 3, text: "Same question?" });
    expect(latestQuestion(transcript.slice(0, 1))?.id).toBe(1);
  });

  it("is nothing while the answer is being judged, or without a transcript", () => {
    expect(latestQuestion([{ role: "interviewer", content: "Q" }, { role: "candidate", content: "A" }])).toBeNull();
    expect(latestQuestion([{ role: "interviewer", content: "  " }])).toBeNull();
    expect(latestQuestion([])).toBeNull();
    expect(latestQuestion(undefined)).toBeNull();
  });
});

/* ------------------------------------------------------------------ read aloud */

describe("reader", () => {
  function setup(voices?: Voice[], lang: Lang = "en") {
    const synth = fakeSynth(voices);
    const reader = createReader(synth.adapter);
    reader.sync({ lang, question: QUESTION_1, locked: false });
    return { synth, reader };
  }

  it("speaks nothing before the learner turns reading on, even for a question already on screen or a new one", () => {
    const { synth, reader } = setup();
    expect(synth.spoken).toHaveLength(0);
    reader.sync({ lang: "en", question: QUESTION_3, locked: false });
    reader.sync({ lang: "en", question: QUESTION_3, locked: false });
    expect(synth.spoken).toHaveLength(0);
    expect(reader.getSnapshot()).toMatchObject({ enabled: false, status: "idle" });
  });

  it("reads the current question when it is turned on, in the language's voice", () => {
    const { synth, reader } = setup([EN, BG], "bg");
    reader.setEnabled(true);
    expect(synth.spoken).toHaveLength(1);
    expect(synth.last().text).toBe(QUESTION_1.text);
    expect(synth.last().voice).toBe(BG);
    expect(reader.getSnapshot()).toMatchObject({ enabled: true, status: "speaking" });
    synth.last().on.end();
    expect(reader.getSnapshot().status).toBe("idle");
  });

  it("reads a new question when it appears, and the new question cancels the previous speech first", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    synth.calls.length = 0;
    reader.sync({ lang: "en", question: QUESTION_3, locked: false });
    expect(synth.calls).toEqual(["cancel", "speak"]);
    expect(synth.last().text).toBe(QUESTION_3.text);
  });

  it("ignores the end and error events of speech that was cancelled", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    const first = synth.last();
    reader.sync({ lang: "en", question: QUESTION_3, locked: false });
    first.on.end();
    first.on.error();
    expect(reader.getSnapshot().status).toBe("speaking");
    synth.last().on.error();
    expect(reader.getSnapshot().status).toBe("idle");
  });

  it("reads the newest question once reading is turned on after it arrived, and only once per question", () => {
    const { synth, reader } = setup();
    reader.sync({ lang: "en", question: QUESTION_3, locked: false });
    reader.setEnabled(true);
    expect(synth.spoken.map((item) => item.text)).toEqual([QUESTION_3.text]);
    reader.sync({ lang: "en", question: { ...QUESTION_3 }, locked: false });
    expect(synth.spoken).toHaveLength(1);
  });

  it("does not speak when there is no question (the answer is being judged) and stops what is playing", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    synth.calls.length = 0;
    reader.sync({ lang: "en", question: null, locked: false });
    expect(synth.calls).toEqual(["cancel"]);
    expect(reader.getSnapshot()).toMatchObject({ status: "idle", hasQuestion: false });
    reader.readAgain();
    expect(synth.spoken).toHaveLength(1);
  });

  it("stops while the answer is sent and reads the next question once unlocked", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    synth.calls.length = 0;
    reader.sync({ lang: "en", question: QUESTION_1, locked: true });
    expect(synth.calls).toEqual(["cancel"]);
    reader.readAgain();
    reader.setEnabled(false);
    reader.setEnabled(true);
    expect(synth.spoken).toHaveLength(1);
    reader.sync({ lang: "en", question: QUESTION_3, locked: true });
    expect(synth.spoken).toHaveLength(1);
    reader.sync({ lang: "en", question: QUESTION_3, locked: false });
    expect(synth.last().text).toBe(QUESTION_3.text);
  });

  it("stops when the switch is turned off or when told to stop (send, unmount)", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    reader.setEnabled(false);
    expect(synth.calls).toEqual(["speak", "cancel"]);
    expect(reader.getSnapshot()).toMatchObject({ enabled: false, status: "idle" });
    reader.setEnabled(true);
    reader.stop();
    expect(synth.calls.slice(-2)).toEqual(["speak", "cancel"]);
    expect(reader.getSnapshot()).toMatchObject({ enabled: true, status: "idle" });
    synth.calls.length = 0;
    reader.stop();
    expect(synth.calls).toEqual([]);
  });

  it("reads again from the start, replacing speech that is playing", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    synth.calls.length = 0;
    reader.readAgain();
    expect(synth.calls).toEqual(["cancel", "speak"]);
    expect(synth.last().text).toBe(QUESTION_1.text);
  });

  it("pauses at the last spoken position and continues from there", () => {
    const { synth, reader } = setup();
    reader.setEnabled(true);
    const position = QUESTION_1.text.indexOf("What");
    synth.last().on.boundary(position);
    synth.last().on.boundary(-5);
    synth.last().on.boundary(10_000);
    reader.pause();
    expect(reader.getSnapshot().status).toBe("paused");
    expect(synth.calls).toEqual(["speak", "cancel"]);
    synth.last().on.end();
    expect(reader.getSnapshot().status).toBe("paused");

    reader.resume();
    expect(synth.last().text).toBe(QUESTION_1.text.slice(position));
    expect(reader.getSnapshot().status).toBe("speaking");
    synth.last().on.end();
    expect(reader.getSnapshot().status).toBe("idle");
    reader.resume();
    expect(synth.spoken).toHaveLength(2);
  });

  it("speaks in the page language even when a Bulgarian question mixes in technical English words", () => {
    const synth = fakeSynth([EN, BG]);
    const reader = createReader(synth.adapter);
    reader.sync({ lang: "bg", question: { id: 1, text: "Обясни разликата между React useEffect и useLayoutEffect." }, locked: false });
    reader.setEnabled(true);
    expect(synth.last().voice).toBe(BG);
    expect(reader.getSnapshot().lang).toBe("bg");
  });

  it("says which voice is used: a missing Bulgarian voice falls back to English, and no voice means no speech", () => {
    const english = setup([EN], "bg");
    expect(english.reader.getSnapshot().availability).toBe("english");
    english.reader.setEnabled(true);
    expect(english.synth.last().voice).toBe(EN);

    const none = setup([], "bg");
    none.reader.setEnabled(true);
    expect(none.synth.spoken).toHaveLength(0);
    expect(none.reader.getSnapshot()).toMatchObject({ availability: "unavailable", status: "idle", lang: "bg" });
  });

  it("follows the voice list as the browser loads it, only while someone is subscribed", () => {
    const synth = fakeSynth([]);
    const reader = createReader(synth.adapter);
    reader.sync({ lang: "bg", question: QUESTION_1, locked: false });
    expect(reader.getSnapshot().availability).toBe("unavailable");
    const listener = vi.fn();
    const unsubscribe = reader.subscribe(listener);
    expect(synth.listeners.size).toBe(1);
    synth.loadVoices([BG]);
    expect(reader.getSnapshot().availability).toBe("preferred");
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    expect(synth.listeners.size).toBe(0);
  });

  it("keeps the same snapshot object while nothing changes, so React does not loop", () => {
    const { reader } = setup();
    const before = reader.getSnapshot();
    reader.sync({ lang: "en", question: { ...QUESTION_1 }, locked: false });
    reader.stop();
    expect(reader.getSnapshot()).toBe(before);
  });

  it("is unsupported without a speech engine and does nothing", () => {
    const reader = createReader<Voice>(null);
    reader.sync({ lang: "en", question: QUESTION_1, locked: false });
    reader.setEnabled(true);
    reader.readAgain();
    expect(reader.getSnapshot()).toMatchObject({ ready: true, supported: false, enabled: false, status: "idle" });
  });
});

/* ------------------------------------------------------------------ dictation */

describe("dictation", () => {
  function setup(typed = "", lang: Lang = "en", options?: { limit?: number }) {
    const recognition = fakeRecognition();
    const dictation = createDictation(recognition.adapter, options);
    const answer = answerBox(typed);
    dictation.sync({ lang, locked: false, answer: answer.binding() });
    return { recognition, dictation, ...answer };
  }

  it("listens in the interview's language and shows the listening state", () => {
    const bulgarian = setup("", "bg");
    bulgarian.dictation.toggle();
    expect(bulgarian.recognition.last().locale).toBe("bg-BG");
    expect(bulgarian.dictation.getSnapshot()).toMatchObject({ listening: true, notice: null });
    const english = setup("", "en");
    english.dictation.toggle();
    expect(english.recognition.last().locale).toBe("en-US");
  });

  it("appends what it hears to what is typed, and never changes anything else", () => {
    const { recognition, dictation, box } = setup("I started with");
    dictation.toggle();
    recognition.last().on.result(" the logs ");
    expect(box.value).toBe("I started with the logs");
    recognition.last().on.result("and then a test");
    expect(box.value).toBe("I started with the logs and then a test");
    expect(box.changes).toHaveLength(2);
  });

  it("keeps text typed while it is listening", () => {
    const { recognition, dictation, box } = setup("one");
    dictation.toggle();
    box.value = "one two";
    dictation.sync({ lang: "en", locked: false, answer: { value: box.value, onChange: (next) => (box.value = next) } });
    recognition.last().on.result("three");
    expect(box.value).toBe("one two three");
  });

  it("respects the answer limit: adds what fits, then stops listening and says the answer is full", () => {
    const { recognition, dictation, box } = setup("x".repeat(1495));
    dictation.toggle();
    recognition.last().on.result("ab cdefgh");
    expect(box.value).toBe(`${"x".repeat(1495)} ab`);
    expect(box.value).toHaveLength(1498);
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: "full" });
    expect(recognition.last().aborts).toBe(1);
    recognition.last().on.result("late words");
    expect(box.value).toHaveLength(1498);
  });

  it.each([1499, 1500, 1501])("will not start for a typed answer of %i characters, where nothing more fits, and says it is full", (length) => {
    const { recognition, dictation, box } = setup("x".repeat(length));
    dictation.toggle();
    expect(recognition.sessions).toHaveLength(0);
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: "full" });
    expect(box.value).toBe("x".repeat(length));
  });

  it("still listens at 1498 characters, where one more letter fits", () => {
    const { recognition, dictation, box } = setup("x".repeat(1498));
    dictation.toggle();
    expect(dictation.getSnapshot()).toMatchObject({ listening: true, notice: null });
    recognition.last().on.result("a");
    expect(box.value).toBe(`${"x".repeat(1498)} a`);
    expect(box.value).toHaveLength(1500);
  });

  it("returns to idle by itself when the browser ends the session after a pause", () => {
    const { recognition, dictation, box } = setup();
    dictation.toggle();
    recognition.last().on.result("short answer");
    recognition.last().on.end();
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: null });
    expect(box.value).toBe("short answer");
    dictation.toggle();
    expect(recognition.sessions).toHaveLength(2);
  });

  it("says nothing was heard when the session ends in silence", () => {
    const { recognition, dictation } = setup();
    dictation.toggle();
    recognition.last().on.end();
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: "no-speech" });
  });

  it.each<[string, DictationNotice | null]>([
    ["not-allowed", "denied"], ["service-not-allowed", "denied"], ["no-speech", "no-speech"],
    ["audio-capture", "no-microphone"], ["network", "error"], ["aborted", null],
  ])("handles the %s error and leaves the typed answer working", (code, notice) => {
    const { recognition, dictation, box } = setup("typed");
    dictation.toggle();
    recognition.last().on.error(code);
    recognition.last().on.end();
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice });
    recognition.last().on.result("ignored");
    expect(box.value).toBe("typed");
    dictation.toggle();
    expect(recognition.sessions).toHaveLength(2);
    expect(dictation.getSnapshot().listening).toBe(true);
  });

  it("reports an error when the browser refuses to start", () => {
    const recognition = fakeRecognition({ throws: true });
    const dictation = createDictation(recognition.adapter);
    dictation.sync({ lang: "en", locked: false, answer: answerBox().binding() });
    dictation.toggle();
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: "error" });
  });

  it("stopping by hand keeps what was already said but turns the indicator off at once", () => {
    const { recognition, dictation, box } = setup();
    dictation.toggle();
    dictation.toggle();
    expect(recognition.last()).toMatchObject({ stops: 1, aborts: 0 });
    expect(dictation.getSnapshot().listening).toBe(false);
    recognition.last().on.result("last words");
    expect(box.value).toBe("last words");
    recognition.last().on.error("no-speech");
    expect(dictation.getSnapshot().notice).toBeNull();
  });

  it("starts a fresh session when asked again while the previous one is still closing", () => {
    const { recognition, dictation } = setup();
    dictation.toggle();
    dictation.toggle();
    dictation.toggle();
    expect(recognition.sessions).toHaveLength(2);
    expect(recognition.sessions[0].aborts).toBe(1);
    expect(dictation.getSnapshot().listening).toBe(true);
  });

  it("stop() (answer sent, page left) aborts and drops results that arrive afterwards", () => {
    const { recognition, dictation, box } = setup("typed");
    dictation.toggle();
    dictation.stop();
    expect(recognition.last().aborts).toBe(1);
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: null });
    recognition.last().on.result("late words");
    recognition.last().on.end();
    expect(box.value).toBe("typed");
    expect(box.changes).toEqual([]);
  });

  it("stop() also drops a session that was already stopped by hand", () => {
    const { recognition, dictation, box } = setup();
    dictation.toggle();
    dictation.toggle();
    dictation.stop();
    recognition.last().on.result("late");
    expect(box.value).toBe("");
  });

  it("stops while the answer is sent and refuses to start until it is free again", () => {
    const { recognition, dictation } = setup();
    dictation.toggle();
    dictation.sync({ lang: "en", locked: true, answer: answerBox().binding() });
    expect(recognition.last().aborts).toBe(1);
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, locked: true });
    dictation.toggle();
    expect(recognition.sessions).toHaveLength(1);
    dictation.sync({ lang: "en", locked: false, answer: answerBox().binding() });
    dictation.toggle();
    expect(recognition.sessions).toHaveLength(2);
  });

  it("is unsupported without a recognizer, with nothing to toggle", () => {
    const dictation = createDictation(null);
    dictation.sync({ lang: "en", locked: false, answer: answerBox().binding() });
    dictation.toggle();
    expect(dictation.getSnapshot()).toMatchObject({ ready: true, supported: false, listening: false });
  });
});

/* ------------------------------------------------------------------ both parts */

describe("interview voice", () => {
  function setup() {
    const synth = fakeSynth();
    const recognition = fakeRecognition();
    const voice = createInterviewVoice({ synth: synth.adapter, recognition: recognition.adapter });
    const answer = answerBox();
    const sync = (input: { locked?: boolean; readOnly?: boolean; question?: typeof QUESTION_1 | null } = {}) =>
      voice.sync({
        lang: "en", question: input.question === undefined ? QUESTION_1 : input.question,
        locked: input.locked ?? false, readOnly: input.readOnly ?? false, answer: answer.binding(),
      });
    sync();
    return { synth, recognition, voice, sync, ...answer };
  }

  it("takes turns on the audio: speaking stops dictation and dictating stops speech", () => {
    const { synth, recognition, voice } = setup();
    voice.dictation.toggle();
    voice.reader.setEnabled(true);
    expect(recognition.last().aborts).toBe(1);
    expect(voice.dictation.getSnapshot().listening).toBe(false);
    expect(voice.reader.getSnapshot().status).toBe("speaking");

    synth.calls.length = 0;
    voice.dictation.toggle();
    expect(synth.calls).toEqual(["cancel"]);
    expect(voice.reader.getSnapshot().status).toBe("idle");
    expect(voice.dictation.getSnapshot().listening).toBe(true);
  });

  it("sending (stop) cancels speech that is playing", () => {
    const { synth, voice } = setup();
    voice.reader.setEnabled(true);
    synth.calls.length = 0;
    voice.stop();
    expect(synth.calls).toEqual(["cancel"]);
    expect(voice.reader.getSnapshot().status).toBe("idle");
  });

  it("sending (stop) aborts dictation, and words that arrive afterwards do not reach the next answer", () => {
    const { recognition, voice, box } = setup();
    voice.dictation.toggle();
    voice.stop();
    expect(recognition.last().aborts).toBe(1);
    recognition.last().on.result("late");
    expect(box.value).toBe("");
    expect(voice.dictation.getSnapshot().listening).toBe(false);
  });

  it("a read-only answer box (preview) disables dictation but not reading", () => {
    const { voice, sync, synth, recognition } = setup();
    sync({ readOnly: true });
    voice.dictation.toggle();
    expect(recognition.sessions).toHaveLength(0);
    voice.reader.setEnabled(true);
    expect(synth.spoken).toHaveLength(1);
  });

  it("works with the browser adapters and a fake window, end to end", () => {
    const win = fakeWindow();
    const voice = createInterviewVoice({ synth: browserSynth(win.asSynth), recognition: browserRecognition(win.asRecognition) });
    const answer = answerBox("typed");
    voice.sync({ lang: "en", question: QUESTION_1, locked: false, readOnly: false, answer: answer.binding() });

    voice.reader.setEnabled(true);
    expect(win.utterances).toHaveLength(1);
    expect(win.utterances[0].text).toBe(QUESTION_1.text);
    expect(win.utterances[0].lang).toBe("en-US");
    win.utterances[0].onend?.();
    expect(voice.reader.getSnapshot().status).toBe("idle");

    voice.dictation.toggle();
    const recognizer = win.recognizers[0];
    expect(recognizer).toMatchObject({ lang: "en-US", continuous: false, interimResults: false, started: true });
    recognizer.onresult?.({
      resultIndex: 0,
      results: [{ isFinal: true, 0: { transcript: "spoken words" } }],
    });
    expect(answer.box.value).toBe("typed spoken words");

    voice.stop();
    expect(recognizer.aborted).toBe(true);
    expect(recognizer.onresult).toBeNull();
    expect(recognizer.onend).toBeNull();
  });
});

/* ------------------------------------------------------------------ what the controls show */

describe("controls view", () => {
  const supported = { ...SERVER_READER_STATE, ready: true, supported: true, availability: "preferred" as const, lang: "en" as const };

  it("shows nothing on the server or before the browser was checked", () => {
    expect(readAloudView(SERVER_READER_STATE)).toMatchObject({ visible: false, unsupported: false });
    expect(dictationView(SERVER_DICTATION_STATE)).toMatchObject({ visible: false, unsupported: false });
  });

  it("explains unsupported browsers instead of showing controls that would do nothing", () => {
    const read = readAloudView({ ...SERVER_READER_STATE, ready: true });
    expect(read).toMatchObject({ visible: false, unsupported: true, pause: null, readAgain: false });
    const dictate = dictationView({ ...SERVER_DICTATION_STATE, ready: true });
    expect(dictate).toMatchObject({ visible: false, unsupported: true });
  });

  it("offers only the switch until reading is on, then pause or continue and read again as they apply", () => {
    const off = readAloudView({ ...supported, hasQuestion: true });
    expect(off).toMatchObject({ visible: true, on: false, pause: null, readAgain: false, voiceNote: null });
    const idle = readAloudView({ ...supported, enabled: true, hasQuestion: true });
    expect(idle).toMatchObject({ on: true, pause: null, readAgain: true });
    expect(readAloudView({ ...supported, enabled: true, hasQuestion: true, status: "speaking" }).pause).toBe("pause");
    expect(readAloudView({ ...supported, enabled: true, hasQuestion: true, status: "paused" }).pause).toBe("continue");
    expect(readAloudView({ ...supported, enabled: true, hasQuestion: false }).readAgain).toBe(false);
    expect(readAloudView({ ...supported, enabled: true, hasQuestion: true, locked: true }).readAgain).toBe(false);
  });

  it("names a missing voice only once reading is on", () => {
    const missing = { ...supported, availability: "unavailable" as const, hasQuestion: true };
    expect(readAloudView(missing).voiceNote).toBeNull();
    expect(readAloudView({ ...missing, enabled: true })).toMatchObject({ voiceNote: "missing", readAgain: false });
    expect(readAloudView({ ...supported, enabled: true, availability: "english" }).voiceNote).toBe("english");
  });

  it("shows the microphone when supported, disabled while locked", () => {
    const state = { ...SERVER_DICTATION_STATE, ready: true, supported: true };
    expect(dictationView(state)).toMatchObject({ visible: true, listening: false, disabled: false, notice: null });
    expect(dictationView({ ...state, listening: true, notice: "denied" })).toMatchObject({ listening: true, notice: "denied" });
    expect(dictationView({ ...state, locked: true }).disabled).toBe(true);
  });
});

describe("controls markup", () => {
  const noop = () => {};
  const readyRead: ReaderState = { ...SERVER_READER_STATE, ready: true, supported: true, availability: "preferred", hasQuestion: true };
  const readyDictation: DictationState = { ...SERVER_DICTATION_STATE, ready: true, supported: true };
  const voice = (read: Partial<ReaderState> = {}, dictation: Partial<DictationState> = {}) => ({
    read: { ...readyRead, ...read },
    dictation: { ...readyDictation, ...dictation },
    setReadAloud: noop, readAgain: noop, pauseReading: noop, resumeReading: noop, toggleDictation: noop, stop: noop,
  }) as InterviewVoice;
  const readAloud = (state: InterviewVoice, lang: Lang = "en") => renderToStaticMarkup(createElement(InterviewReadAloud, { voice: state, lang }));
  const dictation = (state: InterviewVoice, lang: Lang = "en") => renderToStaticMarkup(createElement(InterviewDictation, { voice: state, lang }));

  it("render nothing for the server and first client render, so hydration matches", () => {
    const server = { ...voice(), read: SERVER_READER_STATE, dictation: SERVER_DICTATION_STATE } as InterviewVoice;
    expect(readAloud(server)).toBe("");
    expect(dictation(server)).toBe("");
  });

  it("show a labelled switch with its state, 44 px high, and nothing else while reading is off", () => {
    const html = readAloud(voice());
    expect(html).toContain("Read questions aloud");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("min-h-11");
    expect(html).toContain("motion-reduce:");
    expect(html).not.toContain("Read again");
    expect(html).toContain('aria-live="polite"');
    expect(readAloud(voice({ enabled: true }), "bg")).toContain("Прочети отново");
  });

  it("show pause or continue while speaking or paused", () => {
    expect(readAloud(voice({ enabled: true, status: "speaking" }))).toContain("Pause");
    expect(readAloud(voice({ enabled: true, status: "paused" }))).toContain("Continue");
    expect(readAloud(voice({ enabled: true }))).not.toContain("Pause");
  });

  it("tell about a missing voice in the page language, and say when English is used instead", () => {
    const missing = voice({ enabled: true, availability: "unavailable", lang: "bg" });
    expect(readAloud(missing, "en")).toContain("No Bulgarian voice on this device.");
    expect(readAloud(missing, "bg")).toContain("На това устройство няма български глас.");
    expect(readAloud(missing)).not.toContain("Read again");
    expect(readAloud(voice({ enabled: true, availability: "english", lang: "bg" }))).toContain("Read-aloud uses an English voice.");
  });

  it("say that reading is unavailable, without any button, when the browser cannot speak", () => {
    const html = readAloud(voice({ supported: false }));
    expect(html).toContain("Read-aloud is unavailable in this browser.");
    expect(html).not.toContain("<button");
  });

  it("show the microphone with the privacy line directly under it and the listening state", () => {
    const html = dictation(voice());
    expect(html).toContain("Dictate answer");
    expect(html).toContain('aria-pressed="false"');
    expect(html.indexOf("<button")).toBeLessThan(html.indexOf("may send the audio"));
    expect(html).not.toContain("Listening");
    const listening = dictation(voice({}, { listening: true }));
    expect(listening).toContain('aria-pressed="true"');
    expect(listening).toContain("Listening…");
    expect(listening).toContain("motion-reduce:animate-none");
    expect(dictation(voice({}, { locked: true }))).toContain("disabled");
    expect(dictation(voice(), "bg")).toContain("изпраща звука");
  });

  it("say that dictation is unavailable, without a microphone button, and keep typing working", () => {
    const html = dictation(voice({}, { supported: false }));
    expect(html).toContain("Dictation isn’t available in this browser. You can type your answer.");
    expect(html).not.toContain("<button");
    expect(dictation(voice({}, { supported: false }), "bg")).toContain("Можеш да напишеш отговора.");
  });

  it.each<[DictationNotice, string]>([
    ["denied", "Microphone access is blocked"], ["no-speech", "I didn’t hear anything"],
    ["no-microphone", "No microphone found"], ["error", "Dictation couldn’t start"],
    ["full", "reached 1500 characters"],
  ])("show the %s message", (notice, text) => {
    expect(dictation(voice({}, { notice }))).toContain(text);
  });
});

describe("interview voice text", () => {
  it("has every voice text in both languages, and says audio may leave the device", () => {
    const en = coachCopy.en.interview.voice;
    const bg = coachCopy.bg.interview.voice;
    expect(Object.keys(bg).sort()).toEqual(Object.keys(en).sort());
    for (const [key, text] of Object.entries(en)) {
      const other = bg[key as keyof typeof bg];
      if (typeof text === "string") {
        expect(text.length).toBeGreaterThan(0);
        expect(other).not.toBe(text);
      } else {
        expect(en.dictationFull(1500)).toContain("1500");
        expect(bg.dictationFull(1500)).toContain("1500");
      }
    }
    expect(en.privacy).toMatch(/send the audio/);
    expect(bg.privacy).toMatch(/изпраща звука/);
  });
});

/* ------------------------------------------------------------------ browser adapters */

class FakeUtterance {
  voice: unknown = null;
  lang = "";
  onboundary: ((event: { charIndex: number }) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

class FakeRecognizer {
  lang = "";
  continuous = true;
  interimResults = true;
  maxAlternatives = 0;
  started = false;
  stopped = false;
  aborted = false;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }> }) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start() { this.started = true; }
  stop() { this.stopped = true; }
  abort() { this.aborted = true; }
}

function fakeWindow() {
  const utterances: FakeUtterance[] = [];
  const recognizers: FakeRecognizer[] = [];
  const listeners = new Map<string, Set<() => void>>();
  const engine = {
    voices: [EN, BG] as unknown as SpeechSynthesisVoice[],
    cancelled: 0,
    getVoices() { return this.voices; },
    speak(utterance: unknown) { utterances.push(utterance as FakeUtterance); },
    cancel() { this.cancelled += 1; },
    addEventListener(type: string, listener: () => void) {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    },
    removeEventListener(type: string, listener: () => void) { listeners.get(type)?.delete(listener); },
  };
  class Recognizer extends FakeRecognizer {
    constructor() {
      super();
      recognizers.push(this);
    }
  }
  const synth = { speechSynthesis: engine, SpeechSynthesisUtterance: FakeUtterance } as never;
  const recognition = { SpeechRecognition: Recognizer } as never;
  return { utterances, recognizers, listeners, engine, asSynth: synth, asRecognition: recognition };
}

describe("browser adapters", () => {
  it("are missing, not broken, where the browser has no speech support", () => {
    expect(browserSynth(undefined)).toBeNull();
    expect(browserSynth({} as never)).toBeNull();
    expect(browserSynth({ speechSynthesis: {} } as never)).toBeNull();
    expect(browserRecognition(undefined)).toBeNull();
    expect(browserRecognition({})).toBeNull();
  });

  it("use the prefixed recognizer when that is all the browser has", () => {
    const win = fakeWindow();
    const Prefixed = (win.asRecognition as { SpeechRecognition: new () => FakeRecognizer }).SpeechRecognition;
    const adapter = browserRecognition({ webkitSpeechRecognition: Prefixed } as never);
    expect(adapter).not.toBeNull();
  });

  it("speak with the chosen voice, report boundaries, end and errors, and keep voice-change listeners balanced", () => {
    const win = fakeWindow();
    const synth = browserSynth(win.asSynth);
    if (!synth) throw new Error("expected a synth adapter");
    const events: string[] = [];
    synth.speak("Hello there", BG as unknown as SpeechSynthesisVoice, {
      boundary: (index) => events.push(`boundary ${index}`),
      end: () => events.push("end"),
      error: () => events.push("error"),
    });
    const [utterance] = win.utterances;
    expect(utterance).toMatchObject({ text: "Hello there", voice: BG, lang: "bg-BG" });
    utterance.onboundary?.({ charIndex: 6 });
    utterance.onend?.();
    utterance.onerror?.();
    expect(events).toEqual(["boundary 6", "end", "error"]);

    synth.cancel();
    expect(win.engine.cancelled).toBe(1);
    const listener = () => {};
    const unsubscribe = synth.onVoicesChanged(listener);
    expect(win.listeners.get("voiceschanged")?.size).toBe(1);
    unsubscribe();
    expect(win.listeners.get("voiceschanged")?.size).toBe(0);
  });

  it("recognize one phrase at a time, pass final results only, and detach on abort", () => {
    const win = fakeWindow();
    const adapter = browserRecognition(win.asRecognition);
    if (!adapter) throw new Error("expected a recognition adapter");
    const heard: string[] = [];
    const errors: string[] = [];
    const ended = vi.fn();
    const session = adapter.start("bg-BG", { result: (text) => heard.push(text), error: (code) => errors.push(code), end: ended });
    const [recognizer] = win.recognizers;
    expect(recognizer).toMatchObject({ lang: "bg-BG", continuous: false, interimResults: false, maxAlternatives: 1, started: true });

    recognizer.onresult?.({
      resultIndex: 1,
      results: [
        { isFinal: true, 0: { transcript: "already handled" } },
        { isFinal: false, 0: { transcript: "still talking" } },
        { isFinal: true, 0: { transcript: "second" } },
        { isFinal: true },
      ],
    });
    expect(heard).toEqual(["second"]);
    recognizer.onerror?.({ error: "no-speech" });
    recognizer.onend?.();
    expect(errors).toEqual(["no-speech"]);
    expect(ended).toHaveBeenCalledTimes(1);

    session.stop();
    expect(recognizer.stopped).toBe(true);
    expect(recognizer.onresult).not.toBeNull();
    session.abort();
    expect(recognizer.aborted).toBe(true);
    expect([recognizer.onresult, recognizer.onerror, recognizer.onend]).toEqual([null, null, null]);
  });

  it("let a refusal to start reach the controller", () => {
    const win = fakeWindow();
    const Refusing = class extends FakeRecognizer {
      start(): void { throw new Error("InvalidStateError"); }
    };
    const adapter = browserRecognition({ SpeechRecognition: Refusing } as never);
    const dictation = createDictation(adapter);
    dictation.sync({ lang: "en", locked: false, answer: answerBox().binding() });
    dictation.toggle();
    expect(dictation.getSnapshot()).toMatchObject({ listening: false, notice: "error" });
    expect(win.recognizers).toHaveLength(0);
  });
});
