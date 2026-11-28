import type { SkillKey } from "./skills";

export type InterviewTurn = { role: "interviewer" | "candidate"; content: string };
export type InterviewSkillScore = { skill: SkillKey; score: number };
export type InterviewVerdict = "passed" | "not_yet";
export type InterviewResult = {
  scores: InterviewSkillScore[];
  verdict: InterviewVerdict;
  improvements: { lessonId: string; action: string }[];
};

/** Pass with an average of at least 70 and every skill scored between 50 and 100. */
export function passesInterview(scores: readonly InterviewSkillScore[]): boolean {
  if (!scores.length || scores.some(({ score }) => !Number.isFinite(score) || score < 50 || score > 100)) {
    return false;
  }
  return scores.reduce((total, { score }) => total + score, 0) >= 70 * scores.length;
}
