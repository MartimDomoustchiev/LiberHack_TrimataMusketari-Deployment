import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SkillKey } from "@/lib/contracts";
import { isNotReady } from "@/lib/career/db";
import { buildSkillProfile, evidenceFromRows, type SkillProfile } from "@/lib/compat/levels-core";

type Result<T> = { data: T | null; error: { code?: string | null } | null };

/** One read that never throws: a missing table or any failure just means "nothing to add" (only the error code is logged). */
async function read<T>(run: () => PromiseLike<Result<T>>, what: string): Promise<T | null> {
  try {
    const { data, error } = await run();
    if (error) {
      if (!isNotReady(error)) console.error(`loadSkillProfile: ${what} failed:`, error.code);
      return null;
    }
    return data;
  } catch {
    console.error(`loadSkillProfile: ${what} threw`);
    return null;
  }
}

/**
 * Everything the user can do, with where it came from. Reads only the user's OWN rows through their own client
 * (RLS) and also filters by user id explicitly:
 * - `skill_evidence` (the real source, after Martin's Day 0 migration), highest levels first, so that the 2000-row limit could
 *   only ever cut off the lowest ones;
 * - the skills already on the profile: achievement skills (EVIDENCE_LEVEL.achievement) and declared skills
 *   (DECLARED_SKILL_LEVEL), so the % is meaningful before that table exists.
 * Never throws; a missing table is not an error.
 */
export async function loadSkillProfile(supabase: SupabaseClient, userId: string): Promise<SkillProfile> {
  const [evidenceRows, profileRow, achievementRows] = await Promise.all([
    read<unknown[]>(
      () => supabase.from("skill_evidence").select("skill, skill_level, evidence_source, ref_id")
        .eq("user_id", userId).order("skill_level", { ascending: false }).limit(2000),
      "skill_evidence",
    ),
    read<{ declared_skills?: unknown; skills?: unknown }>(
      () => supabase.from("profiles").select("declared_skills, skills").eq("id", userId).maybeSingle(),
      "profile",
    ),
    read<{ skills?: unknown }[]>(() => supabase.from("achievements").select("skills").eq("user_id", userId).limit(500), "achievements"),
  ]);

  const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const declaredSkills = strings(profileRow?.declared_skills);
  let achievementSkills = (achievementRows ?? []).flatMap((a) => strings(a?.skills));
  if (achievementRows === null) {
    // the achievements could not be read: profile.skills is declared + achievement skills, so take what is not declared
    const declared = new Set(declaredSkills.map((s) => s.trim().toLowerCase()));
    achievementSkills = strings(profileRow?.skills).filter((s) => !declared.has(s.trim().toLowerCase()));
  }
  return buildSkillProfile({ evidence: evidenceFromRows(evidenceRows), achievementSkills, declaredSkills });
}

/**
 * Every skill the user has evidence for -> the highest level (0-100). The compatibility % is computed from this
 * on every read, so new evidence (an exercise, a certificate) raises it on the next page load.
 */
export async function loadSkillLevels(supabase: SupabaseClient, userId: string): Promise<Map<SkillKey, number>> {
  return (await loadSkillProfile(supabase, userId)).levels;
}
