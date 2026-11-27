import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { PROFILE_COLUMNS, loadPrivateFields } from "@/lib/profile-columns";

/** Signed-in user + their profile, or redirect to /login. Use at the top of protected pages and actions. */
export async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: publicFields } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", user.id)
    .single<Profile>();
  // signed in but no profile row: sign out first, or /login would send them straight back here
  if (!publicFields) redirect("/auth/signout");
  const profile: Profile = { ...publicFields, ...(await loadPrivateFields(supabase, user.id)) };

  return { supabase, user, profile };
}

/** Same as requireUser, but also sends users who have not finished onboarding to /onboarding. */
export async function requireOnboarded() {
  const ctx = await requireUser();
  if (!ctx.profile.onboarded) redirect("/onboarding");
  return ctx;
}

/** Signed-in user + profile, or nulls. Memoized per request, so the header, footer and page share one lookup. */
export const getOptionalUser = cache(async function getOptionalUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: publicFields } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", user.id)
    .single<Profile>();
  if (!publicFields) return { supabase, user, profile: null };
  const profile: Profile = { ...publicFields, ...(await loadPrivateFields(supabase, user.id)) };
  return { supabase, user, profile };
});
