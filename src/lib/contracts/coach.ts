import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { AttemptResult, Concept } from "./learn";

export { passesInterview } from "./interview";
export type { InterviewResult, InterviewSkillScore, InterviewTurn, InterviewVerdict } from "./interview";

export type MentorInput = {
  concepts: Concept[];
  timeSpentS: number;
  replays: number;
  tutorQuestions: string[];
  results?: AttemptResult[];
};
export type MentorReview = {
  summary: string;
  strengths: string[];
  weakConcepts: string[];
  nextAction: string;
};
export type ChapterStatus = {
  stepsDone: number;
  stepsTotal: number;
  interviewPassed: boolean;
  done: boolean;
};

/** Read step and interview status for the signed-in owner's chapter. */
export async function chapterStatus(chapterId: string): Promise<ChapterStatus> {
  const empty = { stepsDone: 0, stepsTotal: 0, interviewPassed: false, done: false };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return empty;

  const { data: chapter, error } = await supabase.from("path_chapters")
    .select("path_id, test_out").eq("id", chapterId).eq("user_id", user.id).maybeSingle();
  if (error?.code === "PGRST205" || error?.code === "42P01") return empty;
  if (error) throw new Error("Could not read chapter", { cause: error });
  if (!chapter) return empty;

  const [steps, interview] = await Promise.all([
    supabase.from("path_steps").select("done").eq("path_id", chapter.path_id).eq("chapter_id", chapterId),
    supabase.from("chapter_interviews").select("id").eq("user_id", user.id)
      .eq("chapter_id", chapterId).eq("passed", true).limit(1),
  ]);
  const statusError = steps.error ?? interview.error;
  if (statusError?.code === "PGRST205" || statusError?.code === "42P01") return empty;
  if (statusError) throw new Error("Could not read chapter status", { cause: statusError });

  const stepsTotal = steps.data?.length ?? 0;
  const stepsDone = steps.data?.filter((step) => step.done).length ?? 0;
  const interviewPassed = Boolean(interview.data?.length);
  const done = interviewPassed && (chapter.test_out || (stepsTotal > 0 && stepsDone === stepsTotal));
  return { stepsDone, stepsTotal, interviewPassed, done };
}
