"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID = /^[0-9a-f-]{36}$/i;

/** Admins verify (or un-verify) employers and experienced members. RLS and a trigger enforce admin-only. */
export async function setVerified(userId: string, value: boolean) {
  const { supabase, profile } = await requireUser();
  if (!profile.is_admin) return;
  await supabase.from("profiles").update({ is_verified: value }).eq("id", userId);
  revalidatePath("/admin");
}

/** Marks a report as reviewed. Only admins can update reports (RLS). */
export async function closeReport(reportId: string) {
  const { supabase, profile } = await requireUser();
  if (!profile.is_admin || !UUID.test(reportId)) return;
  await supabase.from("reports").update({ status: "closed", handled_at: new Date().toISOString() }).eq("id", reportId);
  revalidatePath("/admin");
}

/** Removes a reported person's photo (the files too) and closes the report. */
export async function removeReportedPhoto(reportId: string, userId: string) {
  const { supabase, profile } = await requireUser();
  if (!profile.is_admin || !UUID.test(reportId) || !UUID.test(userId)) return;
  const admin = createAdminClient();
  await admin.from("profiles").update({ avatar_path: null }).eq("id", userId);
  const { data: files } = await admin.storage.from("avatars").list(userId, { limit: 100 });
  const paths = (files ?? []).map((f) => `${userId}/${f.name}`);
  if (paths.length > 0) await admin.storage.from("avatars").remove(paths);
  await supabase.from("reports").update({ status: "closed", handled_at: new Date().toISOString() }).eq("id", reportId);
  revalidatePath("/admin");
}
