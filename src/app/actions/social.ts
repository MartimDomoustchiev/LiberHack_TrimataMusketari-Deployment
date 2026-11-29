"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";
import { insertJobMessage } from "@/lib/messages";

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

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Messages are only about jobs (migration 73): anyone may write to the person who posted a live listing, about that
 * listing, and either side may answer a conversation the other started. The database enforces it.
 * `listing_id` says which listing the conversation is about; it is optional on later messages.
 * Field names and the returned shape are the same as before: the phone app calls this through the bridge.
 */
export async function sendMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const recipient = str(formData, "recipient_id", 60);
  const body = str(formData, "body", 2000);
  const listing = str(formData, "listing_id", 60);
  const company = str(formData, "company_id", 60);
  if (!body) return { error: t.social.errEmpty };
  if (recipient.toLowerCase() === user.id) return { error: t.social.errSelf };
  if (!UUID.test(recipient) || (listing && !UUID.test(listing)) || (company && !UUID.test(company))) return { error: t.social.errReply };
  const blockedBody = await moderationError(t, [body]);
  if (blockedBody) return { error: blockedBody };

  const sent = await insertJobMessage(supabase, profile, {
    sender_id: user.id, recipient_id: recipient.toLowerCase(), body, listing_id: listing.toLowerCase() || null,
    company_id: company.toLowerCase() || null,
  });
  if (!sent) return { error: t.social.errReply };
  revalidatePath("/messages");
  revalidatePath(`/messages/${recipient.toLowerCase()}`);
  return { ok: true, message: t.social.sent };
}
