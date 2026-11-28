import type { LevelTask, TaskChecks } from "@/lib/learn/answer-state";
import type { GradeTaskResult } from "@/lib/learn/api";

/** Claim the question before awaiting the server so rapid checks spend quota only once. */
export async function checkTaskOnce(
  checks: TaskChecks,
  question: LevelTask,
  answer: string,
  grade: (questionId: string, answer: string) => Promise<GradeTaskResult>,
): Promise<GradeTaskResult | undefined> {
  if (checks.has(question.id)) return;
  checks.set(question.id, "pending");
  try {
    const result = await grade(question.id, answer);
    if (result.ok) checks.set(question.id, { answer, grade: result.grade, seal: result.seal });
    return result;
  } finally {
    if (checks.get(question.id) === "pending") checks.delete(question.id);
  }
}
