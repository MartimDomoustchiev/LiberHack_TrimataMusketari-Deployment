import { describe, expect, it } from "vitest";
import { DAILY_QUIZ_XP_CAP } from "@/lib/quiz";
import { parseLessonContent } from "@/lib/learn/content";
import {
  exerciseSkillEvidence, exerciseXp, lessonSkillEvidence, masteredConcepts,
  parseExerciseAnswers, scoreExercise, stepIsFinished,
} from "@/lib/learn/exercise";

const lesson = parseLessonContent({
  sections: [{ id: "s1", heading: "CSS layout", body: "Flexbox and Grid lay out elements.", speakable: "Flexbox and Grid lay out elements." }],
  sources: [],
  concepts: [
    { tag: "flexbox", label: "Flexbox", skill: "CSS" },
    { tag: "grid", label: "Grid", skill: "css" },
    { tag: "elements", label: "Elements", skill: "HTML" },
    { tag: "typography", label: "Typography", skill: "Typography" },
  ],
  exercise: [
    { id: "q1", concept: "flexbox", kind: "choice", prompt: "Which property aligns items across the main axis?", options: ["gap", "justify-content", "align-items"], answer: 1, explain: "Justification works along the main axis." },
    { id: "q2", concept: "flexbox", kind: "fill", prompt: "Use display: ___ for Flexbox.", options: ["flex", "grid"], answer: 0, explain: "Flex makes the element a flex container." },
    { id: "q3", concept: "grid", kind: "truefalse", prompt: "Grid can lay out rows and columns.", options: ["True", "False"], answer: 0, explain: "Grid is two-dimensional." },
    { id: "q4", concept: "elements", kind: "choice", prompt: "Which element represents a link?", options: ["a", "p", "span"], answer: 0, explain: "An anchor with an href is a link." },
    { id: "q5", concept: "unrecognized", kind: "truefalse", prompt: "The line-height property is inherited.", options: ["True", "False"], answer: 0, explain: "Line-height is inherited." },
  ],
});
if (!lesson) throw new Error("Invalid exercise fixture");
const { concepts, exercise } = lesson;

describe("exercise answers", () => {
  it.each(["{", "null", '{"0":1}', '["1"]', "[true]", "[null]", "[1.5]", "[-2]", "[3]", "[1,2]", "[1,0,0,0,0,0]", " ".repeat(1024) + "[]"])(
    "rejects invalid or oversized answers %s", (value) => {
      expect(parseExerciseAnswers(value, exercise)).toBeNull();
    },
  );

  it("accepts partial answers and -1, and treats missing trailing answers as unanswered", () => {
    const answers = parseExerciseAnswers("[1,-1,0]", exercise);
    expect(answers).toEqual([1, -1, 0]);
    expect(parseExerciseAnswers("[]", exercise)).toEqual([]);
    expect(scoreExercise(exercise, answers!)).toEqual({
      correct: 2,
      total: 5,
      results: [
        { questionId: "q1", chosen: 1, correct: true, concept: "flexbox" },
        { questionId: "q2", chosen: -1, correct: false, concept: "flexbox" },
        { questionId: "q3", chosen: 0, correct: true, concept: "grid" },
        { questionId: "q4", chosen: -1, correct: false, concept: "elements" },
        { questionId: "q5", chosen: -1, correct: false, concept: "unrecognized" },
      ],
    });
  });
});

describe("skill evidence", () => {
  it("requires every question on a concept to be correct", () => {
    const { results } = scoreExercise(exercise, [1, 1, 0, -1, -1]);
    expect(masteredConcepts(results)).toEqual(new Set(["grid"]));
    expect(exerciseSkillEvidence(concepts, results, "a1")).toEqual([
      { skill: "css", level: 60, source: "exercise", refId: "a1" },
    ]);
  });

  it("records one row per mastered skill and skips unrecognized or untested concepts", () => {
    const { results } = scoreExercise(exercise, [1, 0, 0, 0, 0]);
    expect(exerciseSkillEvidence(concepts, results, "a1")).toEqual([
      { skill: "css", level: 60, source: "exercise", refId: "a1" },
      { skill: "html", level: 60, source: "exercise", refId: "a1" },
    ]);
  });

  it("recognizes every lesson skill when read, including skills without exercise questions", () => {
    expect(lessonSkillEvidence(concepts, "l1")).toEqual([
      { skill: "css", level: 35, source: "lesson", refId: "l1" },
      { skill: "html", level: 35, source: "lesson", refId: "l1" },
      { skill: "typography", level: 35, source: "lesson", refId: "l1" },
    ]);
  });
});

describe("exercise XP", () => {
  const now = new Date("2026-07-26T22:00:00Z"); // July 27 in Sofia

  it("awards the perfect bonus and halves the award on a replay", () => {
    expect(exerciseXp(5, 5, false, [], now)).toBe(35);
    expect(exerciseXp(5, 5, true, [], now)).toBe(17);
  });

  it("applies the cap at Sofia midnight, including DST", () => {
    const recent = [
      { xp: DAILY_QUIZ_XP_CAP, created_at: "2026-07-26T20:59:59Z" },
      { xp: DAILY_QUIZ_XP_CAP - 3, created_at: "2026-07-26T21:00:00Z" },
    ];
    expect(exerciseXp(5, 5, false, recent, now)).toBe(3);
    expect(exerciseXp(5, 5, true, [...recent, { xp: 3, created_at: "2026-07-26T21:30:00Z" }], now)).toBe(0);
  });
});

describe("step completion", () => {
  const attempted = { lesson_attempts: [{ id: "a1" }, { id: "a2" }] };
  const unattempted = { lesson_attempts: [] };

  it("needs at least one attempt on every lesson", () => {
    expect(stepIsFinished([])).toBe(false);
    expect(stepIsFinished([attempted, unattempted])).toBe(false);
    expect(stepIsFinished([attempted, { lesson_attempts: [{ id: "a3" }] }])).toBe(true);
  });
});
