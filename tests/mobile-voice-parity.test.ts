import { describe, expect, it } from "vitest";
import { parseVoicePosition, sentenceStart } from "@/lib/learn/voice";
import * as phone from "../mobile/src/features/learn/voice/model";

// The phone app cannot import from src/, so mobile/src/features/learn/voice/model.ts holds copies of the website's
// sentenceStart and parseVoicePosition. The saved position is shared (the website saves it, the phone resumes from it and
// the other way round), so both sides must read and cut text the same way.
describe("the phone's voice helpers match the website's", () => {
  const texts = [
    "",
    "   ",
    "One sentence only",
    "First. Second! Third? Fourth…",
    "  Leading spaces. Then more.",
    "Първо изречение. Второ изречение! Трето? Четвърто…",
    "He said \"stop.\" Then he left. “Another one.” Done.",
    "Line one\nLine two\r\nLine three. Tail",
    "Version 3.14 is out. Really… yes.",
    "Ends with a period.",
    "Ends with a space. ",
    "Quote »край.« Следва още.",
    "(Скоби.) След тях. [Квадратни.] Накрая.",
  ];
  const offsets = [-5, 0, 1, 3.7, 10, 17, 25, 40, 1000, Number.NaN, Number.POSITIVE_INFINITY];

  it.each(texts)("cuts %j at the same sentence for every offset", (text) => {
    for (const offset of [...offsets, text.length - 1, text.length, text.length + 1]) {
      expect(phone.sentenceStart(text, offset), `${JSON.stringify(text)} at ${offset}`).toBe(sentenceStart(text, offset));
    }
  });

  const positions: unknown[] = [
    { mode: "lesson", sectionId: "s1", charIndex: 0 },
    { mode: "lesson", sectionId: "s1", charIndex: 100_000 },
    { mode: "lesson", sectionId: "s1", charIndex: 100_001 },
    { mode: "lesson", sectionId: "s1", charIndex: -1 },
    { mode: "lesson", sectionId: "s1", charIndex: 1.5 },
    { mode: "lesson", sectionId: "s1", charIndex: "3" },
    { mode: "lesson", sectionId: "s1", charIndex: Number.NaN },
    { mode: "lesson", sectionId: "s1", charIndex: 5, questionId: "q1" },
    { mode: "lesson", sectionId: "s1", charIndex: 5, questionId: "" },
    { mode: "exercise", sectionId: "s1", charIndex: 5, questionId: "q1" },
    { mode: "exercise", sectionId: "s1", charIndex: 5 },
    { mode: "exercise", sectionId: "s1", charIndex: 5, questionId: "x".repeat(20) },
    { mode: "exercise", sectionId: "s1", charIndex: 5, questionId: "x".repeat(21) },
    { mode: "lesson", sectionId: "", charIndex: 5 },
    { mode: "lesson", sectionId: "x".repeat(20), charIndex: 5 },
    { mode: "lesson", sectionId: "x".repeat(21), charIndex: 5 },
    { mode: "lesson", sectionId: 7, charIndex: 5 },
    { mode: "reading", sectionId: "s1", charIndex: 5 },
    { mode: "lesson", sectionId: "s1", charIndex: 5, extra: true },
    { sectionId: "s1", charIndex: 5 },
    { mode: "lesson", charIndex: 5 },
    {},
    [],
    null,
    undefined,
    "lesson",
    42,
  ];

  it.each(positions.map((position) => [JSON.stringify(position) ?? "undefined", position] as const))("reads %s the same way", (_name, position) => {
    expect(phone.parseVoicePosition(position)).toEqual(parseVoicePosition(position));
  });
});
