import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isNotReady, isUniqueViolation } from "@/lib/career/db";
import { isUuid } from "@/lib/compat/job-profiles-core";
import { dayKey, planSnapshots, snapshotRowsFrom, type SnapshotItem, type SnapshotRow } from "@/lib/compat/snapshots-core";

/**
 * compat_snapshots: one row per user per job per day, so /career can say "+12% since you started".
 * Reads go through the user's own client (RLS: own rows) and are filtered by user id too; writes use the service
 * role. Everything is tolerant: a missing table means "no line", never an error.
 */

async function readRows(supabase: SupabaseClient, userId: string, jobIds: string[]): Promise<SnapshotRow[] | null> {
  try {
    const { data, error } = await supabase
      .from("compat_snapshots")
      .select("job_profile_id, percent, snapshot_day")
      .eq("user_id", userId)
      .in("job_profile_id", jobIds)
      .order("snapshot_day", { ascending: true })
      .limit(2000);
    if (error) {
      if (!isNotReady(error)) console.error("compat_snapshots read failed:", error.code);
      return null;
    }
    return snapshotRowsFrom(data);
  } catch {
    return null;
  }
}

async function writeRows(userId: string, rows: SnapshotRow[]): Promise<void> {
  if (rows.length === 0) return;
  try {
    const admin = createAdminClient();
    const withUser = rows.map((r) => ({ ...r, user_id: userId }));
    const { error } = await admin.from("compat_snapshots").insert(withUser);
    if (!error || isNotReady(error)) return;
    // One bad row must not drop the others: a unique index on (user, job, day) that already has one of them, or a job
    // profile that was deleted since (foreign key) would make the whole batch fail. Write them one by one instead.
    let failed = 0;
    for (const row of withUser) {
      const one = await admin.from("compat_snapshots").insert(row);
      if (one.error && !isUniqueViolation(one.error) && !isNotReady(one.error)) failed += 1;
    }
    if (failed > 0) console.error("compat_snapshots write failed for", failed, "of", withUser.length, "rows, batch code:", error.code);
  } catch {
    console.error("compat_snapshots write threw");
  }
}

/**
 * Records today's % for each job (at most one snapshot per user per job per day; check, then insert) and
 * returns, per job id, how many points it rose since the FIRST snapshot (null = no rise, show no line).
 * `userId` must be the signed-in user: it is written as the owner of the rows.
 */
export async function trackCompat(supabase: SupabaseClient, userId: string, items: SnapshotItem[]): Promise<Map<string, number | null>> {
  const valid = items.filter((i) => isUuid(i.jobProfileId));
  if (valid.length === 0) return new Map();
  const existing = await readRows(supabase, userId, [...new Set(valid.map((i) => i.jobProfileId))]);
  if (existing === null) return new Map(); // table missing or unreadable: no snapshots, no line
  const plan = planSnapshots(existing, valid, dayKey());
  await writeRows(userId, plan.toInsert);
  return plan.deltas;
}

/** Same as `trackCompat` but writes nothing: for pages that only want the "+N% since you started" number. */
export async function readCompatDeltas(supabase: SupabaseClient, userId: string, items: SnapshotItem[]): Promise<Map<string, number | null>> {
  const valid = items.filter((i) => isUuid(i.jobProfileId));
  if (valid.length === 0) return new Map();
  const existing = await readRows(supabase, userId, [...new Set(valid.map((i) => i.jobProfileId))]);
  return existing === null ? new Map() : planSnapshots(existing, valid, dayKey()).deltas;
}
