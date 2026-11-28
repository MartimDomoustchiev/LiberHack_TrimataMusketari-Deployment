// owner: Aleksandar, ALE-3 player actions (agent "player" replaces these stubs)
"use server";

import type { FinishExerciseResult, MarkReadResult } from "@/lib/learn/api";

/** Score a finished exercise on the server and save the attempt. `answersJson` is a JSON array of chosen option indexes, one per question (-1 = unanswered). */
export async function finishExercise(lessonId: string, answersJson: string): Promise<FinishExerciseResult> {
  void lessonId;
  void answersJson;
  return { ok: false, error: "Exercises are not ready yet." };
}

/** Record that the lesson text was read (time spent, sections replayed). */
export async function markLessonRead(lessonId: string, timeSpentS: number, replays: number): Promise<MarkReadResult> {
  void lessonId;
  void timeSpentS;
  void replays;
  return { ok: false, error: "Not ready yet." };
}
