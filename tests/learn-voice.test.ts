import { describe, expect, it } from "vitest";
import type { Lang } from "@/lib/i18n/dictionaries";
import { parseCommand, parseVoicePosition, pickVoice, sentenceStart } from "@/lib/learn/voice";

describe("sentenceStart", () => {
  it.each([
    ["First sentence. Second one! Third?", "Second"],
    ["First sentence. Second one! Third?", "Third"],
    ["Първо изречение. Второ! Трето?", "Второ"],
    ["Първо изречение. Второ! Трето?", "Трето"],
    ["Мисля… После продължавам.", "После"],
    ["The answer was “Yes!” Then we left.", "Then"],
    ["Line one\n\n  Line two", "Line two"],
    ["Първи ред\r\nВтори ред", "Втори"],
  ])("finds the sentence in %s at %s", (text, sentence) => {
    const start = text.indexOf(sentence);
    expect(sentenceStart(text, start)).toBe(start);
    expect(sentenceStart(text, start + 2)).toBe(start);
  });

  it("clamps indexes and keeps the final punctuation in its sentence", () => {
    const text = "First. Second.  ";
    expect(sentenceStart(text, -100)).toBe(0);
    expect(sentenceStart(text, 0)).toBe(0);
    expect(sentenceStart(text, text.indexOf("."))).toBe(0);
    expect(sentenceStart(text, text.length)).toBe(7);
    expect(sentenceStart(text, 1000)).toBe(7);
    expect(sentenceStart(text, Number.NaN)).toBe(0);
    expect(sentenceStart("   First sentence", 0)).toBe(3);
    expect(sentenceStart(" \n ", 20)).toBe(0);
    expect(sentenceStart("", 20)).toBe(0);
  });
});

describe("parseCommand", () => {
  it.each([
    ["pause", "пауза", "pause"], ["pause", "спри!", "STOP."],
    ["continue", "ПРОДЪЛЖИ", "continue"], ["continue", "продължи", "Resume!"],
    ["repeat", "повтори", "Repeat!"], ["repeat", "отначало", "repeat"],
    ["next", "следващ", "next"], ["next", "напред", "next"], ["next", "нататък", "next"],
    ["back", "назад", "back"], ["back", "предишен", "PREVIOUS"],
  ])("recognizes %s in Bulgarian and English", (type, bg, en) => {
    expect(parseCommand(bg, "bg")).toEqual({ type });
    expect(parseCommand(en, "en")).toEqual({ type });
  });

  it.each([
    ["bg", "А.", "първи"], ["bg", "Отговор: Б!", "втори"], ["bg", "В", "трети"], ["bg", "Г", "четвърти"],
    ["en", "a.", "first"], ["en", "ANSWER B!", "second"], ["en", "C", "third"], ["en", "D", "fourth"],
  ] as const)("recognizes letter and ordinal answers in %s (%s, %s)", (lang, letter, ordinal) => {
    const answer = letter.replace(/[^\p{L}]/gu, "").slice(-1).toLowerCase();
    const index = (lang === "bg" ? "абвг" : "abcd").indexOf(answer);
    expect(parseCommand(letter, lang)).toEqual({ type: "answer", index });
    expect(parseCommand(ordinal, lang)).toEqual({ type: "answer", index });
  });

  it.each<[Lang, string, string]>([["bg", "Вярно!", "невярно"], ["en", "TRUE", "false."]])(
    "recognizes true and false in %s", (lang, yes, no) => {
      expect(parseCommand(yes, lang)).toEqual({ type: "truefalse", value: true });
      expect(parseCommand(no, lang)).toEqual({ type: "truefalse", value: false });
    },
  );

  it("accepts alternate-language transcripts and ignores unrelated speech", () => {
    expect(parseCommand("Pause!", "bg")).toEqual({ type: "pause" });
    expect(parseCommand("Answer B", "bg")).toEqual({ type: "answer", index: 1 });
    for (const unknown of ["", "unknown", "don't stop", "отговор Д", "this is true", "A1"]) {
      expect(parseCommand(unknown, "en")).toBeNull();
    }
  });
});

describe("pickVoice", () => {
  const gb = { lang: "en-GB", name: "UK English" };
  const us = { lang: "EN_us", name: "US English" };
  const bg = { lang: "bg-BG", name: "Bulgarian" };

  it("prefers an exact language tag regardless of case and falls back within the language", () => {
    expect(pickVoice([gb, us, bg], "en")).toBe(us);
    expect(pickVoice([gb, us, bg], "bg")).toBe(bg);
    expect(pickVoice([bg, gb], "en")).toBe(gb);
  });

  it("returns null when the requested language is unavailable", () => {
    expect(pickVoice([gb, us, { lang: "bgn" }], "bg")).toBeNull();
    expect(pickVoice([], "en")).toBeNull();
  });
});

describe("parseVoicePosition", () => {
  const valid = { mode: "lesson", sectionId: "section-1", charIndex: 100_000 };

  it("accepts a lesson position and requires a question id in exercise mode", () => {
    expect(parseVoicePosition(valid)).toEqual(valid);
    const exercise = { ...valid, mode: "exercise", questionId: "q1" };
    expect(parseVoicePosition(exercise)).toEqual(exercise);
    expect(parseVoicePosition({ ...valid, mode: "exercise" })).toBeNull();
  });

  it("rejects untrusted positions with invalid property types, bounds or extra keys", () => {
    for (const value of [null, [], { ...valid, mode: "other" }, { ...valid, sectionId: "" },
      { ...valid, sectionId: "x".repeat(21) }, { ...valid, questionId: 12 }, { ...valid, charIndex: 0.15 },
      { ...valid, charIndex: -1 }, { ...valid, charIndex: "1" }, { ...valid, charIndex: 100_001 }, { ...valid, status: "done" }]) {
      expect(parseVoicePosition(value)).toBeNull();
    }
  });
});
