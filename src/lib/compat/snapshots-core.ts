import { todayInSofia } from "@/lib/dates";

/**
 * Pure logic of the "+N% since you started" line, based on rows from compat_snapshots.
 * No database and no Next.js, so it is unit-tested directly; `snapshots.ts` does the reading and writing.
 *
 * Rule: at most ONE snapshot per user per job per day, and the delta is "now" minus the FIRST snapshot.
 */

export type SnapshotRow = { job_profile_id: string; percent: number; snapshot_day: string };
export type SnapshotItem = { jobProfileId: string; percent: number };
export type SnapshotPlan = {
  /** snapshots to write: one for each job that has none for `today` yet */
  toInsert: SnapshotRow[];
  /** per job: how many points higher the % is than at the first snapshot; null when it did not rise (no line is shown) */
  deltas: Map<string, number | null>;
};

/** `YYYY-MM-DD` in Sofia time (the people here are in Bulgaria and the servers run in UTC), so "once a day" changes at midnight there, not at 02:00 or 03:00. */
export function dayKey(date: Date = new Date()): string {
  return todayInSofia(date);
}

/** A percentage as a whole number from 0 to 100; null when it is not a number. */
export function cleanPercent(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
}

/** How many points the % rose since the first snapshot. Only a rise is reported: 0 and drops give null. */
export function deltaSince(firstPercent: number | null, nowPercent: number): number | null {
  if (firstPercent === null) return null;
  const delta = Math.round(nowPercent) - Math.round(firstPercent);
  return delta > 0 ? delta : null;
}

export function snapshotRowsFrom(rows: unknown): SnapshotRow[] {
  if (!Array.isArray(rows)) return [];
  const out: SnapshotRow[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const percent = cleanPercent(r.percent);
    if (typeof r.job_profile_id !== "string" || typeof r.snapshot_day !== "string") continue;
    if (percent === null) continue;
    out.push({ job_profile_id: r.job_profile_id, percent, snapshot_day: r.snapshot_day.slice(0, 10) });
  }
  return out;
}

/** The earliest row of one job (by day), or null. */
function firstOf(rows: SnapshotRow[]): SnapshotRow | null {
  let first: SnapshotRow | null = null;
  for (const row of rows) if (!first || row.snapshot_day < first.snapshot_day) first = row;
  return first;
}

/**
 * What to write and what to show. `existing` are the user's snapshots for these jobs. A job with a snapshot
 * for `today` gets no new one; a job with no snapshot at all gets one today, and its delta is null (it just started).
 */
export function planSnapshots(existing: SnapshotRow[], items: SnapshotItem[], today: string): SnapshotPlan {
  const byJob = new Map<string, SnapshotRow[]>();
  for (const row of existing) byJob.set(row.job_profile_id, [...(byJob.get(row.job_profile_id) ?? []), row]);

  const toInsert: SnapshotRow[] = [];
  const deltas = new Map<string, number | null>();
  const seen = new Set<string>();
  for (const item of items) {
    const percent = cleanPercent(item.percent);
    if (percent === null || seen.has(item.jobProfileId)) continue;
    seen.add(item.jobProfileId);
    const rows = byJob.get(item.jobProfileId) ?? [];
    if (!rows.some((r) => r.snapshot_day === today)) {
      toInsert.push({ job_profile_id: item.jobProfileId, percent, snapshot_day: today });
    }
    deltas.set(item.jobProfileId, deltaSince(firstOf(rows)?.percent ?? null, percent));
  }
  return { toInsert, deltas };
}
