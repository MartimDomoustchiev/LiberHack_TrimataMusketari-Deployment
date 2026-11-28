"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";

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

/** Old installed clients receive a localized unavailable response. */
export async function sendMessage(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  void _prev;
  void _formData;
  await requireUser();
  const { t } = await getT();
  return { error: t.social.messagesRemoved };
}
