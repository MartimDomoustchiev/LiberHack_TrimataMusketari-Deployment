import type { SupabaseClient } from "@supabase/supabase-js";
import type { GeneratedStep } from "@/lib/ai/path";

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

  // before migration 7: step by step
  const { error: delError } = await supabase.from("paths").delete().eq("user_id", userId);
  if (delError) return { ok: false, message: "Could not replace your path. Try again." };

  const { data: path, error } = await supabase
    .from("paths")
    .insert({ user_id: userId, dream })
    .select("id")
    .single();
  if (error || !path) return { ok: false, message: "Could not save your path. Try again." };

  const { error: stepsError } = await supabase.from("path_steps").insert(
    steps.map((s, i) => ({ path_id: path.id, position: i + 1, title: s.title, description: s.description })),
  );
  if (stepsError) return { ok: false, message: "Could not save your path steps. Try again." };
  return { ok: true };
}
