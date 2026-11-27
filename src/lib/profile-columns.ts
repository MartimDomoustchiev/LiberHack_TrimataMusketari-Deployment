import type { SupabaseClient } from "@supabase/supabase-js";

/** Profile fields anyone allowed to see the profile may read (matches the column grant in migration 7). */
export const PROFILE_COLUMNS =
  "id, role, full_name, first_name, middle_name, last_name, headline, bio, city, company_name, declared_skills, skills, open_to, is_discoverable, onboarded, created_at, is_verified, plan, avatar_path, is_anonymous";

/** Private fields, only for the signed-in user themselves. */
export type PrivateFields = {
  is_admin?: boolean;
  verification_note?: string;
  plan_renews_at?: string | null;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
};

/** Reads the signed-in user's private fields (my_private RPC; direct read before migration 7). */
export async function loadPrivateFields(supabase: SupabaseClient, userId: string): Promise<PrivateFields> {
  const { data, error } = await supabase.rpc("my_private");
  if (!error) return ((Array.isArray(data) ? data[0] : data) ?? {}) as PrivateFields;
  const { data: direct } = await supabase
    .from("profiles")
    .select("is_admin, verification_note, plan_renews_at, stripe_customer_id, stripe_subscription_id")
    .eq("id", userId)
    .maybeSingle();
  return (direct ?? {}) as PrivateFields;
}
