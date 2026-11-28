// owner: Aleksandar, task ALE-6
"use server";

import { getLang } from "@/lib/i18n/server";

export type EducateMeForJobResult = { ok: true; addedSteps: number } | { ok: false; error: string };

/** Return the learning action's placeholder until the job-to-path flow is ready. */
export async function educateMeForJob(jobProfileId: string): Promise<EducateMeForJobResult> {
  void jobProfileId;
  const lang = await getLang();
  const error = lang === "bg"
    ? "Обучението за тази позиция още не е достъпно."
    : "Learning for this job is coming soon.";
  return { ok: false, error };
}
