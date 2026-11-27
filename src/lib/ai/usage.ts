import type { SupabaseClient } from "@supabase/supabase-js";

const LIMIT_PER_HOUR = 20;

/** Per-user hourly AI limit backed by the ai_usage table. Records the call when allowed. */
export async function takeAiQuota(
  supabase: SupabaseClient,
  userId: string,
  route: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("called_at", since);

  if (error) return { ok: false, message: "Could not check your AI usage. Try again." };
  if ((count ?? 0) >= LIMIT_PER_HOUR) {
    return { ok: false, message: "You've used the AI a lot this hour. Please try again later." };
  }

  const { error: insertError } = await supabase
    .from("ai_usage")
    .insert({ user_id: userId, route });
  if (insertError) return { ok: false, message: "Could not record your AI usage. Try again." };
  return { ok: true };
}
