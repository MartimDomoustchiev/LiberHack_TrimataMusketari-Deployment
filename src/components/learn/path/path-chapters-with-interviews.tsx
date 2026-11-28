import "server-only";
import type { ComponentProps } from "react";
import { interviewEligibility, type InterviewGateState } from "@/lib/coach/interview";
import { interviewSchemaMissing, type InterviewReader } from "@/lib/coach/interview-server";
import type { PathChapterView } from "@/lib/learn/path-view";
import { PathChapters } from "./path-chapters";

type ChapterInterviewRow = {
  id: string;
  interview_sessions: { id: string }[];
  chapter_interviews: { passed: boolean; created_at: string }[];
};

type PathReader = InterviewReader & { pathId: string };
type Props = Omit<ComponentProps<typeof PathChapters>, "interviewStates"> & PathReader;

async function readInterviewGates({ supabase, userId, pathId }: PathReader, chapters: PathChapterView[]) {
  // The embedded limits apply to each chapter, so the gate only needs one read for the path.
  const { data, error } = await supabase.from("path_chapters")
    .select("id, interview_sessions(id), chapter_interviews(passed, created_at)")
    .eq("user_id", userId).eq("path_id", pathId)
    .eq("interview_sessions.user_id", userId).eq("interview_sessions.status", "active")
    .eq("chapter_interviews.user_id", userId)
    .limit(1, { referencedTable: "interview_sessions" })
    .order("passed", { referencedTable: "chapter_interviews", ascending: false })
    .order("created_at", { referencedTable: "chapter_interviews", ascending: false })
    .limit(1, { referencedTable: "chapter_interviews" })
    .returns<ChapterInterviewRow[]>();

  if (error) {
    const state: InterviewGateState = { kind: interviewSchemaMissing(error) ? "soon" : "error" };
    return new Map(chapters.map(({ id }) => [id, state]));
  }

  const interviews = new Map(data?.map((row) => [row.id, row]));
  const interviewStates = new Map<string, InterviewGateState>();
  const now = Date.now();
  for (const chapter of chapters) {
    const interview = interviews.get(chapter.id);
    const result = interview?.chapter_interviews[0];
    const eligibility = interviewEligibility({
      owned: !!interview,
      stepsDone: chapter.steps.filter((step) => step.done).length,
      stepsTotal: chapter.steps.length,
      testOut: chapter.testOut,
      passed: result?.passed ?? false,
      lastFinishedAt: result ? Date.parse(result.created_at) : null,
      now,
    });
    const state: InterviewGateState = eligibility.kind === "ready" && interview?.interview_sessions.length
      ? { kind: "active" }
      : eligibility;
    interviewStates.set(chapter.id, state);
  }

  return interviewStates;
}

export async function PathChaptersWithInterviews({ supabase, userId, pathId, ...props }: Props) {
  const interviewStates = await readInterviewGates({ supabase, userId, pathId }, props.view.chapters);
  return <PathChapters {...props} interviewStates={interviewStates} />;
}
