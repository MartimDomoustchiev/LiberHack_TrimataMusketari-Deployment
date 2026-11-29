import type { SupabaseClient } from "@supabase/supabase-js";
import type { GeneratedStep } from "@/lib/ai/path";
import { normalizeSkill } from "@/lib/contracts/skills";
import type { Lang } from "@/lib/i18n/dictionaries";

/**
 * Infer each step's language from its title and description. A path can mix languages
 * when steps come from both AI and listings.
 */
export function stepLang(s: { title: string; description: string }): Lang | null {
  const text = `${s.title} ${s.description}`;
  const cyr = (text.match(/\p{Script=Cyrillic}/gu) ?? []).length;
  const lat = (text.match(/[A-Za-z]/g) ?? []).length;
  if (cyr + lat === 0) return null;
  if (cyr / (cyr + lat) >= 0.4) return "bg";
  if (cyr > 0 || lat < 3) return null;

  // One Latin token with at most 12 letters or all uppercase letters can be a technology name.
  // Digits and internal dots or hyphens can be part of the token.
  const tokens = text.match(/[A-Za-z][A-Za-z0-9]*(?:[.-][A-Za-z0-9]+)*/g);
  if (tokens?.length === 1 && (lat <= 12 || !/[a-z]/.test(tokens[0]))) return null;
  return "en";
}

/** The steps that are clearly written in a language other than the one the site is shown in. */
export function stepsToTranslate<T extends { title: string; description: string }>(steps: T[], lang: Lang): T[] {
  return steps.filter((s) => {
    const l = stepLang(s);
    return l !== null && l !== lang;
  });
}

function pathSkillKey(raw: string): string {
  const key = normalizeSkill(raw);
  return key === "питон" || key === "python-програмиране" ? "python" : key;
}

/** Compare whole tokens and phrases so aliases match in prose and Java stays distinct from JavaScript. */
export function stepCoversSkill(title: string, skill: string): boolean {
  const key = pathSkillKey(skill);
  if (!key) return false;

  const tokens = title.normalize("NFKC").match(/[\p{L}\p{N}\p{M}+#]+/gu) ?? [];
  for (let start = 0; start < tokens.length; start++) {
    let phrase = tokens[start];
    if (pathSkillKey(phrase) === key) return true;
    for (let end = start + 1; end < tokens.length; end++) {
      phrase += `-${tokens[end]}`;
      if (pathSkillKey(phrase) === key) return true;
    }
  }
  return false;
}

/**
 * Replaces the user's career path (one path per user). Achievements stay, but lose their step link.
 * replace_path() does it in one transaction, so a failure never leaves the person without a path.
 */
export async function replacePath(
  supabase: SupabaseClient,
  userId: string,
  dream: string,
  steps: GeneratedStep[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { error: rpcError } = await supabase.rpc("replace_path", { p_dream: dream, p_steps: steps });
  if (!rpcError) return { ok: true };
  const missing = rpcError.code === "PGRST202" || rpcError.code === "42883";
  if (!missing) return { ok: false, message: rpcError.message };

  // before migration 7: step by step. The old active row is deactivated first, so deleting it does not promote another
  // path that the new active one would then clash with.
  const { data: old } = await supabase.from("paths").select("id").eq("user_id", userId).eq("is_active", true).maybeSingle();
  if (old) {
    const { error: deactivateError } = await supabase.from("paths").update({ is_active: false }).eq("id", old.id);
    if (deactivateError) return { ok: false, message: "Could not replace your path. Try again." };
    const { error: delError } = await supabase.from("paths").delete().eq("id", old.id);
    if (delError) return { ok: false, message: "Could not replace your path. Try again." };
  }

  const { data: path, error } = await supabase
    .from("paths")
    .insert({ user_id: userId, dream, is_active: true })
    .select("id")
    .single();
  if (error || !path) return { ok: false, message: "Could not save your path. Try again." };

  const { error: stepsError } = await supabase.from("path_steps").insert(
    steps.map((s, i) => ({ path_id: path.id, position: i + 1, title: s.title, description: s.description })),
  );
  if (stepsError) return { ok: false, message: "Could not save your path steps. Try again." };
  return { ok: true };
}
