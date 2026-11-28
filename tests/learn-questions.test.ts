import { describe, expect, it } from "vitest";
import { MAX_ANSWERS_JSON, normalizeTyped, QUESTION_KINDS, QUESTION_LIMITS, typedMatches } from "@/lib/learn/questions";

describe("normalizeTyped", () => {
  it.each([
    ["  GIT  Commit ", "git commit"],
    ["git   commit\t-m", "git commit -m"],
    ["`git status`", "git status"],
    ['"git status"', "git status"],
    ["'Python'", "python"],
    ["“git status”", "git status"],
    ["it’s", "it's"],
    ["SELECT * FROM users;", "select * from users"],
    ["flexbox.", "flexbox"],
    ["Да!", "да"],
    ["ＡＢＣ", "abc"],
    ["`git status`;", "git status"],
    ['"`x`"', "x"],
    ["  ", ""],
    ["", ""],
  ])("turns %j into %j", (input, expected) => {
    expect(normalizeTyped(input)).toBe(expected);
  });

  it("keeps what matters inside the answer", () => {
    expect(normalizeTyped('git commit -m "first"')).toBe('git commit -m "first"');
    expect(normalizeTyped("3,5")).toBe("3,5");
    expect(normalizeTyped("a.b")).toBe("a.b");
  });

  it("is idempotent", () => {
    for (const text of ["  `GIT Status`;  ", "“X”", "Hello, world!!!"]) {
      expect(normalizeTyped(normalizeTyped(text))).toBe(normalizeTyped(text));
    }
  });
});

describe("typedMatches", () => {
  it("matches any accepted spelling after normalizing both sides", () => {
    expect(typedMatches("  Git Status.", ["git status", "git st"])).toBe(true);
    expect(typedMatches("git st", ["Git Status", "`git st`"])).toBe(true);
  });

  it("never matches an empty answer, even against an empty accepted entry", () => {
    expect(typedMatches("   ", [""])).toBe(false);
    expect(typedMatches("", ["a"])).toBe(false);
  });

  it("does not forgive a different answer", () => {
    expect(typedMatches("git stash", ["git status"])).toBe(false);
  });
});

describe("limits", () => {
  it("lists every kind once and keeps the answer payload big enough for one full task answer", () => {
    expect(new Set(QUESTION_KINDS).size).toBe(QUESTION_KINDS.length);
    expect(QUESTION_KINDS).toEqual(["choice", "truefalse", "fill", "multi", "order", "match", "typed", "task"]);
    expect(MAX_ANSWERS_JSON).toBeGreaterThanOrEqual(QUESTION_LIMITS.taskAnswer + 12 * QUESTION_LIMITS.typedAnswer);
  });
});
