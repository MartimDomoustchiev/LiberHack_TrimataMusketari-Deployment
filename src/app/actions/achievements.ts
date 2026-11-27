"use server";

import { revalidatePath } from "next/cache";
import { pastOrToday, todayInSofia } from "@/lib/dates";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { csv, httpUrlOrNull, str, type ActionState } from "@/lib/form";
import { syncProfileSkills } from "@/lib/skills";
import { moderationError } from "@/lib/moderation";

function refresh() {
  revalidatePath("/log");
  revalidatePath("/path");
  revalidatePath("/dashboard");
  revalidatePath("/cv");
}

export async function addAchievement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  if (profile.role === "employer") return { error: t.log.err.employer };

  const title = str(formData, "title", 100);
  if (title.length < 2) return { error: t.log.err.title };

  const proofRaw = str(formData, "proof_url", 300);
  const proof_url = httpUrlOrNull(proofRaw);
  if (proofRaw && !proof_url) return { error: t.log.err.proof };

  const blocked = await moderationError(t, [title, str(formData, "description", 600), str(formData, "skills", 400)]);
  if (blocked) return { error: blocked };

  const dateRaw = str(formData, "achieved_on", 10);
  const achieved_on = pastOrToday(dateRaw) ?? todayInSofia();

  // the step must belong to this user's own path
  let step_id: string | null = null;
  const stepRaw = str(formData, "step_id", 60);
  if (stepRaw) {
    const { data: step } = await supabase
      .from("path_steps")
      .select("id, paths!inner(user_id)")
      .eq("id", stepRaw)
      .eq("paths.user_id", user.id)
      .single();
    if (!step) return { error: t.log.err.step };
    step_id = step.id;
  }

  const { error } = await supabase.from("achievements").insert({
    user_id: user.id,
    step_id,
    title,
    description: str(formData, "description", 600),
    skills: csv(str(formData, "skills", 400), 10),
    achieved_on,
    proof_url,
  });
  if (error) return { error: t.log.err.save };

  // attaching to a step moves the path forward
  if (step_id) await supabase.from("path_steps").update({ done: true }).eq("id", step_id);
  await syncProfileSkills(supabase, user.id);
  refresh();
  return { ok: true, message: step_id ? t.log.loggedMoved : t.log.logged };
}

export async function deleteAchievement(id: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("achievements").delete().eq("id", id).eq("user_id", user.id);
  await syncProfileSkills(supabase, user.id);
  refresh();
}

export async function updateAchievement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const id = str(formData, "id", 60);
  const title = str(formData, "title", 100);
  if (title.length < 2) return { error: t.log.err.title };

  const proofRaw = str(formData, "proof_url", 300);
  const proof_url = httpUrlOrNull(proofRaw);
  if (proofRaw && !proof_url) return { error: t.log.err.proof };

  const blocked = await moderationError(t, [title, str(formData, "description", 600), str(formData, "skills", 400)]);
  if (blocked) return { error: blocked };

  const dateRaw = str(formData, "achieved_on", 10);
  const update: Record<string, unknown> = {
    title,
    description: str(formData, "description", 600),
    skills: csv(str(formData, "skills", 400), 10),
    proof_url,
  };
  const day = pastOrToday(dateRaw);
  if (day) update.achieved_on = day;

  // .eq("user_id") as well as RLS: only your own achievements can change
  const { data, error } = await supabase.from("achievements").update(update).eq("id", id).eq("user_id", user.id).select("id");
  if (error || !data?.length) return { error: t.log.err.save };

  await syncProfileSkills(supabase, user.id);
  refresh();
  return { ok: true, message: t.common.saved };
}
