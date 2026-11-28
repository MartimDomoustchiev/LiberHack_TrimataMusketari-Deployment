import "server-only";

/**
 * ADAPTER for "Educate me for this job" (PARALLEL_PLAN.md ALE-6 / DEN-6).
 *
 * The real `educateMeForJob(jobProfileId)` belongs to Aleksandar (it builds a path for the job, or adds a
 * "Gaps for <job>" chapter to the existing one) and does not exist yet. Until then this adapter answers
 * `{ ok: false, error: "not-ready" }`, and the job page shows a calm "not available yet" message.
 *
 * To switch it on, replace the body below with a call to Martin's Day 0 stub or to Aleksandar's real function
 * (same signature and result as in PARALLEL_PLAN.md §2). Nothing else needs to change: the action in
 * `src/app/actions/career-jobs.ts` and the button only look at this result.
 */
export type EducateResult = { ok: true; addedSteps: number } | { ok: false; error: string };

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the parameter is part of the signature the real function keeps
export async function educateMeForJob(_jobProfileId: string): Promise<EducateResult> {
  return { ok: false, error: "not-ready" };
}
