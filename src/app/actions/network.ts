"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { moderationError } from "@/lib/moderation";

function refresh() {
  revalidatePath("/network");
  revalidatePath("/profile/[id]", "page");
  revalidatePath("/dashboard");
  revalidatePath("/messages", "layout");
}

export async function sendConnectionRequest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  if (profile.role === "employer") return { error: t.network.employersNote };
  const addressee = str(formData, "addressee_id", 60);
  if (!addressee || addressee === user.id) return { error: t.network.err.generic };
  const blocked = await moderationError(t, [str(formData, "note", 300)]);
  if (blocked) return { error: blocked };

  // RLS checks: both are young people or mentors, the other person is visible, max 30 requests a day
  const { error } = await supabase
    .from("connections")
    .insert({ requester_id: user.id, addressee_id: addressee, note: str(formData, "note", 300) });
  if (error) return { error: error.code === "23505" ? t.network.err.exists : t.network.err.send };
  refresh();
  return { ok: true, message: t.network.sentOk };
}

/** Only the person who received the request can answer it (enforced by RLS). */
export async function respondToRequest(id: string, accept: boolean) {
  const { supabase, user } = await requireUser();
  await supabase
    .from("connections")
    .update({ status: accept ? "accepted" : "declined" })
    .eq("id", id)
    .eq("addressee_id", user.id);
  refresh();
}

/** Cancel a sent request or remove a connection (RLS decides what each side may delete). */
export async function removeConnection(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("connections").delete().eq("id", id).or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);
  refresh();
}
