import type { JobProfile } from "@/lib/compat/contracts-shim";
import { isUuid } from "@/lib/compat/job-profiles-core";

/**
 * Pure part of "which careers does this person have?": turns the person's `job_interests` rows and the matching
 * `job_profiles` into their career goals and the chosen career. No database and no Next.js, so it is unit-tested directly;
 * `interests.ts` does the reading and writing.
 *
 * THE RULE (agreed with the jobs area): a `job_profiles` row is the person's career goal ONLY when their job_interests row
 * has `liked_at` set, and that is set only by `markRoleInterest` (the "Add my dream" form and the "Choose this career"
 * button). The jobs area also writes `job_interests` rows, but with `educate_requested_at` alone (the "Educate me for this
 * job" press on a job ad or on a pasted job text, which is saved with source "role" too). Such a row is NOT a career goal and
 * can never be the chosen career. The chosen career is the goal with the latest `educate_requested_at`.
 */

export type InterestRow = { job_profile_id: unknown; liked_at: unknown; educate_requested_at: unknown };

const isStamp = (value: unknown): value is string => typeof value === "string" && value !== "";

/**
 * The goals (newest liked first) and the chosen one, from this user's rows. `profiles` are the job profiles that were
 * loaded for those rows; only `role` profiles can be a career. Rows of someone else are never passed in: the caller
 * reads them with the user's own client and an explicit user id.
 */
export function selectOwnRoles(rows: unknown, profiles: JobProfile[]): { roles: JobProfile[]; chosen: JobProfile | null } {
  if (!Array.isArray(rows)) return { roles: [], chosen: null };
  const roleById = new Map(profiles.filter((p) => p.source === "role").map((p) => [p.id, p]));

  // two rows for the same role (job_interests has no unique key, so a race can create one): merge them, keeping the latest stamps
  const merged = new Map<string, { id: string; likedAt: string; chosenAt: string }>();
  for (const row of rows as InterestRow[]) {
    if (!row || typeof row !== "object") continue;
    const id = row.job_profile_id;
    // not a goal unless the person liked it (educate-only rows are the jobs area's "Educate me" press)
    if (!isUuid(id) || !isStamp(row.liked_at) || !roleById.has(id)) continue;
    const chosenAt = isStamp(row.educate_requested_at) ? row.educate_requested_at : "";
    const known = merged.get(id);
    if (!known) merged.set(id, { id, likedAt: row.liked_at, chosenAt });
    else {
      if (row.liked_at > known.likedAt) known.likedAt = row.liked_at;
      if (chosenAt > known.chosenAt) known.chosenAt = chosenAt;
    }
  }
  const goals = [...merged.values()];

  // newest goal first, ties kept in the order they came
  goals.sort((a, b) => (a.likedAt < b.likedAt ? 1 : a.likedAt > b.likedAt ? -1 : 0));
  const roles = goals.map((g) => roleById.get(g.id) as JobProfile);

  let chosenId: string | null = null;
  let latest = "";
  for (const g of goals) {
    if (g.chosenAt && g.chosenAt > latest) {
      latest = g.chosenAt;
      chosenId = g.id;
    }
  }
  return { roles, chosen: chosenId ? (roleById.get(chosenId) ?? null) : null };
}
