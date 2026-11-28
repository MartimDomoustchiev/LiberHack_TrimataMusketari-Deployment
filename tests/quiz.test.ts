import { describe, expect, it } from "vitest";
import {
  DAILY_QUIZ_XP_CAP, HEART_REFILL_MS, MAX_HEARTS, cleanQuestion, heartsRowAfter, pickLessonQuestions, currentHearts, heartsAfter, lessonXp,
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

  it("keeps the time already earned toward the next heart when a lesson ends", () => {
    const now = new Date("2026-11-28T10:00:00Z");
    const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
    // 3 hearts, 20 min into the refill: a perfect lesson keeps the 20 min (next heart in 10 min)
    expect(heartsRowAfter(3, ago(20), 0, now)).toEqual({ hearts: 3, updated_at: ago(20) });
    // 50 min ago at 3: one heart came back (4), 20 min into the next; one mistake → 3, still 20 min in
    expect(heartsRowAfter(3, ago(50), 1, now)).toEqual({ hearts: 3, updated_at: ago(20) });
    // full hearts: the clock starts with the first lost heart
    expect(heartsRowAfter(5, ago(200), 2, now)).toEqual({ hearts: 3, updated_at: now.toISOString() });
    expect(heartsRowAfter(null, null, 1, now)).toEqual({ hearts: 4, updated_at: now.toISOString() });
    expect(heartsRowAfter(1, ago(5), 4, now)).toEqual({ hearts: 0, updated_at: ago(5) });
  });

  it("keeps every kind of question when trimming the AI's spare questions", () => {
    const q = (kind: "choice" | "truefalse" | "fill", n: number) =>
      ({ kind, prompt: `${kind} ${n} ___`, options: ["a", "b", "c"], answer: 0, explain: "" });
    const eight = [q("choice", 1), q("choice", 2), q("truefalse", 3), q("choice", 4), q("truefalse", 5), q("choice", 6), q("choice", 7), q("fill", 8)];
    const six = pickLessonQuestions(eight, 6);
    expect(six).toHaveLength(6);
    expect(six.map((x) => x.kind)).toEqual(["choice", "choice", "truefalse", "choice", "truefalse", "fill"]);
    const noFill = [q("choice", 1), q("choice", 2), q("choice", 3), q("choice", 4), q("choice", 5), q("choice", 6), q("truefalse", 7)];
    expect(pickLessonQuestions(noFill, 6).map((x) => x.prompt)).toEqual(["choice 1 ___", "choice 2 ___", "choice 3 ___", "choice 4 ___", "choice 5 ___", "truefalse 7 ___"]);
    expect(pickLessonQuestions(eight.slice(0, 5), 6)).toHaveLength(5);
  });

  it("drops malformed stored questions", () => {
    expect(parseQuestions([{ prompt: "ok?", options: ["a", "b"], answer: 1 }, { prompt: "bad", options: ["a"], answer: 4 }, null])).toHaveLength(1);
    expect(parseQuestions("nope")).toEqual([]);
  });
});
