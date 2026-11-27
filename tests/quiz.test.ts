import { describe, expect, it } from "vitest";
import {
  DAILY_QUIZ_XP_CAP, HEART_REFILL_MS, MAX_HEARTS, cleanQuestion, currentHearts, heartsAfter, lessonXp,
  msUntilNextHeart, parseQuestions, scoreAnswers, sofiaDay,
} from "@/lib/quiz";

describe("quiz rules", () => {
  it("scores answers against the stored questions", () => {
    const qs = [
      { kind: "choice" as const, prompt: "Which tool?", options: ["a", "b", "c"], answer: 2, explain: "" },
      { kind: "truefalse" as const, prompt: "True or not?", options: ["True", "False"], answer: 0, explain: "" },
    ];
    expect(scoreAnswers(qs, [2, 0])).toBe(2);
    expect(scoreAnswers(qs, [1, 0])).toBe(1);
    expect(scoreAnswers(qs, [])).toBe(0);
  });

  it("gives 5 XP per correct answer, +10 for perfect, half for a replay, within the daily cap", () => {
    expect(lessonXp(6, 6)).toBe(40);
    expect(lessonXp(4, 6)).toBe(20);
    expect(lessonXp(6, 6, { replay: true })).toBe(20);
    expect(lessonXp(6, 6, { earnedToday: DAILY_QUIZ_XP_CAP - 15 })).toBe(15);
    expect(lessonXp(6, 6, { earnedToday: DAILY_QUIZ_XP_CAP })).toBe(0);
    expect(lessonXp(0, 0)).toBe(0);
  });

  it("refills one heart every 30 minutes up to 5 and loses one per mistake", () => {
    const t0 = new Date("2026-11-28T10:00:00Z");
    expect(currentHearts(null, null, t0)).toBe(MAX_HEARTS);
    expect(currentHearts(1, t0, new Date(t0.getTime() + HEART_REFILL_MS - 1))).toBe(1);
    expect(currentHearts(1, t0, new Date(t0.getTime() + 2 * HEART_REFILL_MS))).toBe(3);
    expect(currentHearts(4, t0, new Date(t0.getTime() + 10 * HEART_REFILL_MS))).toBe(5);
    expect(msUntilNextHeart(5, t0, t0)).toBe(0);
    expect(msUntilNextHeart(2, t0, new Date(t0.getTime() + 10 * 60 * 1000))).toBe(20 * 60 * 1000);
    expect(heartsAfter(3, 2)).toBe(1);
    expect(heartsAfter(2, 5)).toBe(0);
  });

  it("uses the Sofia calendar day", () => {
    expect(sofiaDay("2026-11-28T22:30:00Z")).toBe("2026-11-29");
    expect(sofiaDay("2026-07-01T20:59:00Z")).toBe("2026-07-01");
  });

  it("cleans AI questions and keeps the right answer after shuffling", () => {
    const q = cleanQuestion({ kind: "choice", prompt: "What does Figma do?", options: ["Design UI", "Edit video", "Mix audio"], answer: 0, explain: "It is a design tool." }, () => 0);
    expect(q).not.toBeNull();
    expect(q!.options[q!.answer]).toBe("Design UI");
    expect(cleanQuestion({ kind: "choice", prompt: "Too few options?", options: ["a", "b"], answer: 0, explain: "" })).toBeNull();
    expect(cleanQuestion({ kind: "choice", prompt: "Answer out of range", options: ["a", "b", "c"], answer: 3, explain: "" })).toBeNull();
    expect(cleanQuestion({ kind: "choice", prompt: "Duplicate options", options: ["a", "A", "c"], answer: 0, explain: "" })).toBeNull();
    expect(cleanQuestion({ kind: "fill", prompt: "No blank in this one", options: ["a", "b", "c"], answer: 0, explain: "" })).toBeNull();
    expect(cleanQuestion({ kind: "truefalse", prompt: "HTML is a language.", options: ["True", "False"], answer: 0, explain: "" })?.options).toEqual(["True", "False"]);
    // the server replaces true/false words with its own in "True, False" order, so a reversed pair is flipped first
    const reversed = cleanQuestion({ kind: "truefalse", prompt: "CSS е език за програмиране.", options: ["Невярно", "Вярно"], answer: 0, explain: "" });
    expect(reversed).toMatchObject({ options: ["Вярно", "Невярно"], answer: 1 });
    expect(cleanQuestion({ kind: "truefalse", prompt: "HTML is a language.", options: ["False.", "True."], answer: 1, explain: "" }))
      .toMatchObject({ options: ["True.", "False."], answer: 0 });
  });

  it("drops malformed stored questions", () => {
    expect(parseQuestions([{ prompt: "ok?", options: ["a", "b"], answer: 1 }, { prompt: "bad", options: ["a"], answer: 4 }, null])).toHaveLength(1);
    expect(parseQuestions("nope")).toEqual([]);
  });
});
