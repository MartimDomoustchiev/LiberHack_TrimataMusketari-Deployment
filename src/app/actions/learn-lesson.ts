// owner: Aleksandar, ALE-3 lesson loader (agent "lesson-content" replaces this stub)
"use server";

import type { OpenLessonResult } from "@/lib/learn/api";

/** Load one of the signed-in user's lessons, writing its content with AI the first time it is opened. */
export async function openLesson(lessonId: string): Promise<OpenLessonResult> {
  void lessonId;
  return { ok: false, reason: "not_ready", error: "Lessons are not ready yet." };
}
