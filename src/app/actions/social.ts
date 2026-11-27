"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";
import { FREE_LIMITS, isPremium } from "@/lib/types";

export async function endorse(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const achievementId = str(formData, "achievement_id", 60);
  const comment = str(formData, "comment", 500);
  if (comment.length < 3) return { error: t.social.errComment };
  const blockedComment = await moderationError(t, [comment]);
  if (blockedComment) return { error: blockedComment };

  // RLS enforces: verified experienced members only, not your own work, owner must be visible
  const { error } = await supabase
    .from("endorsements")
    .insert({ achievement_id: achievementId, endorser_id: user.id, comment });
  if (error) return { error: error.code === "23505" ? t.social.errDuplicate : t.social.errEndorse };
  revalidatePath("/profile/[id]", "page");
  return { ok: true, message: t.social.added };
}

export async function removeEndorsement(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("endorsements").delete().eq("id", id).eq("endorser_id", user.id);
  revalidatePath("/profile/[id]", "page");
}

export async function sendMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const recipient = str(formData, "recipient_id", 60);
  const body = str(formData, "body", 2000);
  if (!body) return { error: t.social.errEmpty };
  if (recipient === user.id) return { error: t.social.errSelf };
  const blockedBody = await moderationError(t, [body]);
  if (blockedBody) return { error: blockedBody };

  // Free employers: at most 3 NEW conversations a month (also enforced in the database).
  // Writing to someone who applied to one of your listings is free.
  if (profile.role === "employer" && !isPremium(profile)) {
    const [{ count: existing }, { count: applied }] = await Promise.all([
      supabase.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", user.id).eq("recipient_id", recipient),
      supabase.from("applications").select("id", { count: "exact", head: true }).eq("applicant_id", recipient).neq("status", "withdrawn"),
    ]);
    if (!existing && !applied) {
      const { data: started, error: countError } = await supabase.rpc("contacts_this_month");
      if (!countError && Number(started) >= FREE_LIMITS.contactsPerMonth) return { error: t.billing.contactLimit };
    }
  }

  // RLS enforces: verified employers may start conversations with discoverable people; others only reply
  const { error } = await supabase.from("messages").insert({ sender_id: user.id, recipient_id: recipient, body });
  if (error) return { error: profile.role === "employer" ? t.social.errEmployer : t.social.errReply };
  revalidatePath("/messages", "layout");
  return { ok: true, message: t.social.sent };
}
