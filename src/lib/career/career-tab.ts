import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Compat } from "@/lib/contracts";
import { normalizeSkill, type SkillKey } from "@/lib/contracts/skills";
import { compatibility } from "@/lib/compat/engine";
import { loadSkillProfile } from "@/lib/compat/levels";
import { withCvSkills } from "@/lib/career/listing-match";

export type CareerPath = { id: string; dream: string; target_job_id: string | null; is_active: boolean };
export type CareerPathCard = { id: string; dream: string; is_active: boolean; compat: Compat | null };

/**
 * What the career tabs share: the person's paths, the skills each path teaches, and their levels (with the CV's skills).
 * Each tab loads this on its own; nothing here renders.
 */
export async function loadCareerPaths(supabase: SupabaseClient, userId: string) {
  const skills = await loadSkillProfile(supabase, userId);
  const { levels } = skills;

  const { data: myPaths } = await supabase.from("paths").select("id, dream, target_job_id, is_active").eq("user_id", userId).order("created_at");
  const paths = (myPaths ?? []) as CareerPath[];

  // the skills of each path: the concepts of its lessons (a path is about these skills)
  const pathIds = paths.map((p) => p.id);
  const { data: stepRows } = pathIds.length
    ? await supabase.from("path_steps").select("path_id, path_lessons(concepts)").in("path_id", pathIds)
    : { data: [] };
  const skillsByPath = new Map<string, Map<SkillKey, string>>();
  for (const step of (stepRows ?? []) as { path_id: string; path_lessons: { concepts: unknown }[] | null }[]) {
    const set = skillsByPath.get(step.path_id) ?? new Map<SkillKey, string>();
    for (const lesson of step.path_lessons ?? []) {
      for (const concept of Array.isArray(lesson.concepts) ? lesson.concepts : []) {
        // a concept is { tag, label, skill } (or a plain text in older paths): the skill is what the path teaches
        const raw = typeof concept === "string" ? { skill: concept, label: concept } : (concept as { skill?: unknown; label?: unknown } | null);
        const skill = typeof raw?.skill === "string" ? raw.skill.trim() : "";
        if (!skill) continue;
        const key = normalizeSkill(skill);
        if (!set.has(key)) set.set(key, typeof raw?.label === "string" && raw.label.trim() ? raw.label.trim() : skill);
      }
    }
    skillsByPath.set(step.path_id, set);
  }

  const { data: cvRow } = await supabase.from("cvs").select("skills").eq("user_id", userId).maybeSingle();
  const cvSkills = Array.isArray(cvRow?.skills) ? (cvRow.skills as string[]) : [];
  const levelsWithCv = withCvSkills(levels, cvSkills);

  // each path is laid out like the chosen career: how well the person fits the skills its lessons teach
  const pathCards: CareerPathCard[] = paths.map((p) => {
    const requirements = [...(skillsByPath.get(p.id) ?? new Map<SkillKey, string>()).entries()].map(([skill, label]) => ({ skill, label, weight: 2 as const, minLevel: 50 }));
    return { id: p.id, dream: p.dream, is_active: p.is_active, compat: requirements.length ? compatibility(levelsWithCv, { requirements }) : null };
  });

  return { paths, pathCards, skillsByPath, levels, levelsWithCv };
}
