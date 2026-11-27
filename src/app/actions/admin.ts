"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";

/** Admins verify (or un-verify) employers and experienced members. RLS and a trigger enforce admin-only. */
export async function setVerified(userId: string, value: boolean) {
  const { supabase, profile } = await requireUser();
  if (!profile.is_admin) return;
  await supabase.from("profiles").update({ is_verified: value }).eq("id", userId);
  revalidatePath("/admin");
}
