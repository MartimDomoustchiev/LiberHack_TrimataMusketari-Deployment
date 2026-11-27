"use server";

import { requireUser } from "@/lib/session";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";

const UUID = /^[0-9a-f-]{36}$/i;
const TARGETS = ["profile", "message", "photo", "other"] as const;

/** A member reports a profile or a conversation. Admins review reports in /admin. */
export async function submitReport(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const R = t.report;

  const reported = str(formData, "reported_id", 60);
  const targetRaw = str(formData, "target", 12);
  const target = (TARGETS as readonly string[]).includes(targetRaw) ? targetRaw : "profile";
  const reason = str(formData, "reason", 500);
  if (!UUID.test(reported) || reported === user.id) return { error: R.errGeneric };
  if (reason.length < 3) return { error: R.errReason };

  const { error } = await supabase.from("reports").insert({ reporter_id: user.id, reported_id: reported, target, reason });
  if (error) {
    // the same report is already waiting for review: thank them, nothing more to do
    if (error.code === "23505") return { ok: true, message: R.already };
    if (/daily report limit/i.test(error.message)) return { error: R.errLimit };
    console.error("[report]", error.code, error.message);
    return { error: R.errGeneric };
  }
  return { ok: true, message: R.sent };
}
