import type { SupabaseClient } from "@supabase/supabase-js";

const LIMIT_PER_HOUR = 20;
const LIMIT_MESSAGE = "You've used the AI a lot this hour. Please try again later.";

/**
 * Per-user hourly AI limit. Uses the take_ai_quota() database function, which checks and
 * records in one locked transaction so parallel requests can't slip past the limit.
 * Falls back to a count-then-insert check if that function hasn't been created yet.
 */
export async function takeAiQuota(
  supabase: SupabaseClient,
  userId: string,
  route: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { data, error } = await supabase.rpc("take_ai_quota", { p_route: route });
  if (!error) return data === true ? { ok: true } : { ok: false, message: LIMIT_MESSAGE };

  const missingFunction = error.code === "PGRST202" || error.code === "42883";
  if (!missingFunction) return { ok: false, message: "Could not check your AI usage. Try again." };

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase
    .from("ai_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("called_at", since);
  if (countError) return { ok: false, message: "Could not check your AI usage. Try again." };
  if ((count ?? 0) >= LIMIT_PER_HOUR) return { ok: false, message: LIMIT_MESSAGE };

  const { error: insertError } = await supabase.from("ai_usage").insert({ user_id: userId, route });
  if (insertError) return { ok: false, message: "Could not record your AI usage. Try again." };
  return { ok: true };
}
