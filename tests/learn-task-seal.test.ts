import { describe, expect, it, vi } from "vitest";
import { openModelAnswer, sealModelAnswer, sealTaskGrade, verifyTaskGrade } from "@/lib/learn/task-seal";

vi.mock("server-only", () => ({}));

const binding = { userId: "learner", lessonId: "lesson", questionId: "task", answer: "  SELECT name;\n" };
const key = "fake-service-role-key";
const now = 100_000;

describe("task grade seal", () => {
  const seal = sealTaskGrade(binding, 0.75, key, now);

  it("accepts the exact answer and audience until the two-hour expiry, including a score of zero", () => {
    expect(verifyTaskGrade(seal, binding, key, now + 7_199_999)).toBe(0.75);
    expect(verifyTaskGrade(seal, binding, key, now + 7_200_000)).toBeUndefined();
    expect(verifyTaskGrade(sealTaskGrade(binding, 0, key, now), binding, key, now)).toBe(0);
  });

  it.each([
    { userId: "someone else" }, { lessonId: "other lesson" }, { questionId: "other task" },
    { answer: binding.answer.trim() }, { answer: binding.answer.replace(/\n/, "\r\n") },
  ])("rejects a different audience or answer: %j", (changes) => {
    expect(verifyTaskGrade(seal, { ...binding, ...changes }, key, now)).toBeUndefined();
  });

  it("rejects a modified payload, foreign key, truncated token and extra components", () => {
    const [payload, signature] = seal.split(".");
    const fields = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    fields.score = 1;
    const forged = Buffer.from(JSON.stringify(fields)).toString("base64url") + "." + signature;
    expect(verifyTaskGrade(forged, binding, key, now)).toBeUndefined();
    expect(verifyTaskGrade(seal, binding, "different-key", now)).toBeUndefined();
    expect(verifyTaskGrade(seal, binding, "", now)).toBeUndefined();
    expect(verifyTaskGrade(seal.slice(0, -1), binding, key, now)).toBeUndefined();
    expect(verifyTaskGrade(seal + ".extra", binding, key, now)).toBeUndefined();
  });

  it("encrypts the model answer separately and binds it to its lesson and question", () => {
    const example = "SELECT name FROM employees;";
    const encrypted = sealModelAnswer(example, binding, key);
    expect(encrypted).not.toContain(example);
    expect(openModelAnswer(encrypted, binding, key)).toBe(example);
    expect(() => openModelAnswer(encrypted, { ...binding, questionId: "other" }, key)).toThrow();
  });
});
