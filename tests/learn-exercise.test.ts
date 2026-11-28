import { describe, expect, it } from "vitest";
import { DAILY_QUIZ_XP_CAP } from "@/lib/quiz";
import type { ExerciseAnswer } from "@/lib/contracts";
import { MAX_ANSWERS_JSON, QUESTION_LIMITS, typedMatches } from "@/lib/learn/questions";
import { addedKinds, match, multi, order, task, typed } from "./fixtures/v3/exercise-kinds";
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
  it.each(["{", "null", '{"0":1}', '["1"]', "[true]", "[null]", "[1.5]", "[-2]", "[3]", "[1,2]", "[1,0,0,0,0,0]", " ".repeat(MAX_ANSWERS_JSON) + "[]"])(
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


describe("mixed exercise answers", () => {
  const right = [[2, 0], [1, 2, 0], [2, 0, 1], "  ‘GIT STATUS’! ", "  .cards { display: grid; }  "];
  const wrong = [[1, 3], [0, 1, 2], [0, 1, 2], "git diff", "display: block"];
  const partial = [[0], [1, 2], [2, 1], "git statu", "display: grid"];
  const unanswered = [[], [], [], "", ""];
  it.each([
    { label: "right", answers: right, correct: 5, matchScore: 1, taskScore: 0.7, total: 5 },
    { label: "wrong", answers: wrong, correct: 0, matchScore: 0, taskScore: 0, total: 5 },
    { label: "partial", answers: partial, correct: 0, matchScore: 1 / 3, taskScore: 0.69, total: 5 },
    { label: "unanswered", answers: unanswered, correct: 0, matchScore: 0, taskScore: undefined, total: 4 },
  ])("scores $label answers by kind", ({ answers, correct, matchScore, taskScore, total }) => {
    const parsed = parseExerciseAnswers(JSON.stringify(answers), addedKinds);
    expect(parsed).toEqual(answers);
    const { results, ...summary } = scoreExercise(addedKinds, parsed!, () => taskScore);
    expect(summary).toEqual({ correct, total });
    expect(results).toEqual(addedKinds.slice(0, total).map((question, index) => ({
      questionId: question.id, concept: question.concept, chosen: -1, response: answers[index],
      correct: correct === 5,
      ...(question.kind === "match" ? { score: matchScore } : {}),
      ...(question.kind === "task" ? { score: taskScore } : {}),
    })));
  });

  it("scores a choose-all question right only for exactly the right set, so ticking extra options never counts", () => {
    const multiQuestion = addedKinds.find((question) => question.kind === "multi")!;
    const verdict = (answer: number[]) => scoreExercise([multiQuestion], [answer]).results[0].correct;
    expect(verdict([2, 0])).toBe(true);
    expect(verdict([0, 1, 2])).toBe(false);
    expect(verdict([0, 1, 2, 3])).toBe(false);
    expect(verdict([0])).toBe(false);
  });

  it("treats omitted positions as unanswered and leaves a missing grade out of mastery", () => {
    expect(scoreExercise(addedKinds, []).results).toEqual(scoreExercise(addedKinds, unanswered as ExerciseAnswer[]).results);
    const { results, total } = scoreExercise(addedKinds, right as ExerciseAnswer[]);
    expect(total).toBe(4);
    expect(masteredConcepts(results)).toEqual(new Set(["grid"]));
    expect(scoreExercise([match], [[2, 0, 0]]).results[0].correct).toBe(false);
  });

  it.each([
    [multi, [2, 2]], [order, [2, 0, 0]], [match, [2, 2, 0]],
    [multi, [4]], [order, [3]], [match, [-1]], [multi, ["1"]], [order, [0.5]], [match, [0, 1, 2, 3]],
    [multi, 0], [order, "1,2,0"], [match, { left: 1 }],
    [typed, 0], [typed, []], [typed, "x".repeat(QUESTION_LIMITS.typedAnswer + 1)],
    [task, null], [task, -1], [task, "x".repeat(QUESTION_LIMITS.taskAnswer + 1)], [task, "bad\0text"],
  ] as const)("rejects a malformed answer for $kind", (question, answer) => {
    expect(parseExerciseAnswers(JSON.stringify([answer]), [question])).toBeNull();
  });

  it("accepts valid JSON at 6000 characters and rejects it at 6001 even if the extra character is whitespace", () => {
    const value = JSON.stringify(right).padEnd(MAX_ANSWERS_JSON);
    expect(value).toHaveLength(6000);
    expect(parseExerciseAnswers(value, addedKinds)).toEqual(right);
    expect(parseExerciseAnswers(value + " ", addedKinds)).toBeNull();
  });
});

describe("typed normalization", () => {
  it.each([
    ["ＧＩＴ ＳＴＡＴＵＳ", "git status"],
    ["GIT STATUS", "git status"],
    ["git\t \n status", "git status"],
    ["‘git status’", "git status"],
    ["“git status”", "git status"],
    ["'git status'", "git status"],
    ["`git status`;", "git status"],
    ["  `git status!!`  ", "git status"],
    [' "git status"…', "git status"],
    ["git statu", null],
    ["git status --sort", null],
    ["01", null],
    ["'...'", null],
  ])("matches only the normalized accepted spelling for %s", (answer, accepted) => {
    expect(typedMatches(answer, accepted ? [accepted] : ["git status", "1"])).toBe(accepted !== null);
  });
});
