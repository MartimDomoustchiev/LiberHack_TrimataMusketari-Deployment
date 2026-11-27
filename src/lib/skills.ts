import type { SupabaseClient } from "@supabase/supabase-js";

/** profiles.skills = declared skills + skills from logged achievements (so people are searchable by what they did). */
export async function syncProfileSkills(supabase: SupabaseClient, userId: string) {
  const [{ data: profile }, { data: achievements }] = await Promise.all([
    supabase.from("profiles").select("declared_skills").eq("id", userId).single(),
    supabase.from("achievements").select("skills").eq("user_id", userId),
  ]);
  const seen = new Map<string, string>();
  for (const s of [
    ...((profile?.declared_skills as string[] | undefined) ?? []),
    ...((achievements ?? []).flatMap((a) => a.skills as string[])),
  ]) {
    const k = s.trim().toLowerCase();
    if (k && !seen.has(k)) seen.set(k, s.trim());
  }
  await supabase
    .from("profiles")
    .update({ skills: [...seen.values()].slice(0, 60) })
    .eq("id", userId);
}
