import { z } from "zod";
import type { Lang } from "@/lib/i18n/dictionaries";
import type { learnPlayerEn } from "@/lib/i18n/learn-player";
import type { LevelQuestion } from "./answer-state";
import type { VoiceCommand, VoiceItem, VoicePosition } from "./api";
import { isClosedQuestion } from "./questions";

export const SPEECH_LOCALE: Record<Lang, string> = { bg: "bg-BG", en: "en-US" };

export function questionVoiceItem(question: LevelQuestion, copy: Pick<typeof learnPlayerEn, "blank" | "letters">): VoiceItem {
  const prompt = typeof question.prompt === "string" ? question.prompt : "";
  const lines = [prompt];
  if (isClosedQuestion(question)) {
    lines[0] = prompt.replaceAll("___", copy.blank);
    lines.push(question.options.map((option, i) => `${copy.letters[i]}) ${option}`).join(", "));
  } else {
    switch (question.kind) {
      case "multi": lines.push(question.options.join(", ")); break;
      case "order": lines.push(question.items.join(", ")); break;
      case "match": lines.push(question.left.join(", "), question.right.join(", ")); break;
    }
  }
  return { mode: "exercise", id: question.id, text: lines.join("\n") };
}

export function voiceAnswerIndex(question: LevelQuestion, command: VoiceCommand, trueFalse: readonly string[]): number | null {
  if (!isClosedQuestion(question)) return null;
  if (command.type === "answer") return question.options[command.index] === undefined ? null : command.index;
  if (command.type !== "truefalse" || question.kind !== "truefalse") return null;
  const fallback = command.value ? 0 : 1;
  const label = trueFalse[fallback]?.toLowerCase();
  const option = question.options.findIndex((text) => text.trim().replace(/[.!?]$/, "").toLowerCase() === label);
  return option >= 0 ? option : question.options[fallback] === undefined ? null : fallback;
}

/** Prefer the exact locale, then any regional voice for the same language. */
export function pickVoice<T extends { lang: string }>(voices: readonly T[], lang: Lang): T | null {
  const locale = SPEECH_LOCALE[lang].toLowerCase();
  const tag = (voice: T) => voice.lang.toLowerCase().replace(/_/g, "-");
  return voices.find((voice) => tag(voice) === locale)
    ?? voices.find((voice) => tag(voice).split("-")[0] === lang)
    ?? null;
}

const COMMANDS: Record<Exclude<VoiceCommand["type"], "answer" | "truefalse">, readonly string[]> = {
  pause: ["pause", "stop", "пауза", "спри"],
  continue: ["continue", "resume", "продължи"],
  repeat: ["repeat", "повтори", "отначало"],
  next: ["next", "следващ", "напред", "нататък"],
  back: ["back", "previous", "назад", "предишен"],
};

const LETTERS: Record<Lang, string> = { bg: "абвг", en: "abcd" };
const ORDINALS: Record<Lang, readonly string[]> = {
  bg: ["първи", "втори", "трети", "четвърти"],
  en: ["first", "second", "third", "fourth"],
};

export function parseCommand(transcript: string, lang: Lang): VoiceCommand | null {
  const text = transcript.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  for (const type of ["pause", "continue", "repeat", "next", "back"] as const) {
    if (COMMANDS[type].includes(text)) return { type };
  }
  if (text === "true" || text === "вярно") return { type: "truefalse", value: true };
  if (text === "false" || text === "невярно") return { type: "truefalse", value: false };

  const numbered = /^(?:answer|отговор) ([1-4])$/.exec(text);
  if (numbered) return { type: "answer", index: Number(numbered[1]) - 1 };
  const answer = text.replace(/^(?:answer|отговор) /, "");
  // Try the active language first. Some recognizers transcribe single letters in the other alphabet.
  for (const language of [lang, lang === "bg" ? "en" : "bg"] as const) {
    const index = answer.length === 1 ? LETTERS[language].indexOf(answer) : ORDINALS[language].indexOf(answer);
    if (index >= 0) return { type: "answer", index };
  }
  return null;
}

/** Find the sentence containing a UTF-16 speech boundary. Offsets on the end punctuation stay in that sentence. */
export function sentenceStart(text: string, charIndex: number): number {
  const index = Math.min(text.length, Math.max(0, Math.trunc(charIndex) || 0));
  const first = text.search(/\S/u);
  if (first < 0) return 0;

  let start = first;
  for (const separator of text.matchAll(/(?:[.!?…]+[”’"'»“’\])}]*|[\r\n]+)\s*/gu)) {
    const next = separator.index + separator[0].length;
    if (next > index || next === text.length) break;
    start = next;
  }
  return start;
}

const ItemId = z.string().min(1).max(20);
const Position = z.strictObject({
  mode: z.enum(["lesson", "exercise"]),
  sectionId: ItemId,
  charIndex: z.number().int().min(0).max(100_000),
  questionId: ItemId.optional(),
}).refine((position) => position.mode === "lesson" || position.questionId !== undefined);

export function parseVoicePosition(value: unknown): VoicePosition | null {
  const result = Position.safeParse(value);
  return result.success ? result.data : null;
}
