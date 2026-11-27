"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";

export async function endorse(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const achievementId = str(formData, "achievement_id", 60);
  const comment = str(formData, "comment", 500);
  if (comment.length < 3) return { error: "Write a short comment." };

  // RLS enforces: experienced users only, not your own work, owner must be visible
  const { error } = await supabase
    .from("endorsements")
    .insert({ achievement_id: achievementId, endorser_id: user.id, comment });
  if (error) {
    if (error.code === "23505") return { error: "You already endorsed this." };
    return { error: "You can't endorse this achievement." };
  }
  revalidatePath("/profile/[id]", "page");
  return { ok: true, message: "Endorsement added." };
}

export async function removeEndorsement(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("endorsements").delete().eq("id", id).eq("endorser_id", user.id);
  revalidatePath("/profile/[id]", "page");
}

export async function sendMessage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const recipient = str(formData, "recipient_id", 60);
  const body = str(formData, "body", 2000);
  if (!body) return { error: "Write a message first." };
  if (recipient === user.id) return { error: "You can't message yourself." };

  const { error } = await supabase
    .from("messages")
    .insert({ sender_id: user.id, recipient_id: recipient, body });
  if (error) {
    return {
      error:
        profile.role === "employer"
          ? "Could not send the message."
          : "You can only reply to someone who has written to you first.",
    };
  }
  revalidatePath("/messages", "layout");
  return { ok: true, message: "Sent." };
}
