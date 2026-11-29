import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isNotReady } from "@/lib/career/db";
import { loadChapterProgress, loadPositionItems, topGaps } from "@/lib/career/positions";
import { CATALOG } from "@/lib/certificates/catalog";
import type { GapInput, RankContext } from "@/lib/certificates/rank";
import { compatibility, hasRequirements } from "@/lib/compat/engine";
import type { SkillKey } from "@/lib/contracts";
import { loadJobProfile } from "@/lib/compat/job-profiles";

export type CertificateContext = { gaps: GapInput[]; context: RankContext; ownedIds: Set<string> };

/** Certificates this user already added with "I have it": the catalog ids kept in `skill_evidence.ref_id`. */
async function loadOwnedIds(supabase: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await supabase.from("skill_evidence")
    .select("ref_id").eq("user_id", userId).eq("evidence_source", "certificate");
  if (error) {
    if (!isNotReady(error)) console.error("[certificates] owned failed:", error.code);
    return new Set();
  }
  const known = new Set(CATALOG.map((e) => e.id));
  return new Set((data ?? []).map((r) => r.ref_id).filter((id): id is string => typeof id === "string" && known.has(id)));
}

/** The user's own path: the dream and (once Aleksandar's column exists) the id of the job the path aims at. */
async function loadPath(supabase: SupabaseClient, userId: string): Promise<{ dream: string | null; targetJobId: string | null }> {
  let res = await supabase.from("paths").select("dream, target_job_id").eq("user_id", userId).eq("is_active", true).maybeSingle();
  if (res.error && isNotReady(res.error)) res = await supabase.from("paths").select("dream").eq("user_id", userId).eq("is_active", true).maybeSingle();
  if (res.error || !res.data) return { dream: null, targetJobId: null };
  const row = res.data as { dream?: unknown; target_job_id?: unknown };
  return {
    dream: typeof row.dream === "string" ? row.dream : null,
    targetJobId: typeof row.target_job_id === "string" && row.target_job_id ? row.target_job_id : null,
  };
}

/**
 * What the certificate suggestions are based on:
 * 1. the gaps of the career the path aims at (`paths.target_job_id` -> its saved profile -> `compatibility()`), else
 * 2. when the person has some evidence, the skills that the best-matching positions ask for and they lack (read from
 *    the saved profiles only: no AI and no writes here).
 * Plus the current learning context (the first unfinished chapter, the target job and the dream) and what they already own.
 * Never throws for a missing table: the parts that cannot be read are just empty.
 */
export async function loadCertificateContext(supabase: SupabaseClient, userId: string, levels: ReadonlyMap<SkillKey, number>): Promise<CertificateContext> {
  const [ownedIds, path, chapters] = await Promise.all([loadOwnedIds(supabase, userId), loadPath(supabase, userId), loadChapterProgress(supabase, userId)]);
  const current = chapters.find((c) => !c.done);

  let gaps: GapInput[] = [];
  let goal: string | null = null;
  if (path.targetJobId) {
    const job = await loadJobProfile(path.targetJobId);
    if (job && hasRequirements(job)) {
      goal = job.title;
      gaps = compatibility(levels as Map<SkillKey, number>, job).gaps.map((g) => ({ skill: g.skill, label: g.label, weight: g.weight * Math.max(1, g.need - g.have) }));
    }
  }
  if (gaps.length === 0 && levels.size > 0) {
    const { items } = await loadPositionItems({ supabase, userId, levels });
    gaps = topGaps(items);
  }
  return { gaps, ownedIds, context: { goal, chapter: current?.title || null, dream: path.dream } };
}
