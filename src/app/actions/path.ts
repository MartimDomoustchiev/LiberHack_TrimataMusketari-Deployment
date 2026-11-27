"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { str, type ActionState } from "@/lib/form";
import { takeAiQuota } from "@/lib/ai/usage";
import { generatePath, MAX_DREAM_LENGTH } from "@/lib/ai/path";
import { replacePath } from "@/lib/paths";
import { moderationError } from "@/lib/moderation";

export async function regeneratePath(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const dream = str(formData, "dream", MAX_DREAM_LENGTH);
  if (dream.length < 3) return { error: t.path.err.dream };
  const blockedDream = await moderationError(t, [dream]);
  if (blockedDream) return { error: blockedDream };

  const quota = await takeAiQuota(supabase, user.id, "path", t);
  if (!quota.ok) return { error: quota.message };

  const { steps, usedFallback } = await generatePath(dream, t);
  if (usedFallback) {
    // the AI is busy: keep the current path instead of replacing it with the generic one
    const { count } = await supabase.from("paths").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (count) return { error: t.path.err.aiBusy };
  }
  const saved = await replacePath(supabase, user.id, dream, steps);
  if (!saved.ok) return { error: t.path.err.save };

  revalidatePath("/path");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: usedFallback ? t.path.createdFallback : t.path.created,
  };
}

async function ownStep(stepId: string) {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("path_steps")
    .select("id, path_id, position, paths!inner(user_id)")
    .eq("id", stepId)
    .eq("paths.user_id", user.id)
    .single();
  return { supabase, step: data as { id: string; path_id: string; position: number } | null };
}

export async function toggleStep(stepId: string, done: boolean) {
  const { supabase, step } = await ownStep(stepId);
  if (!step) return;
  await supabase.from("path_steps").update({ done }).eq("id", step.id);
  revalidatePath("/path");
  revalidatePath("/dashboard");
}

export async function updateStep(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
  const stepId = str(formData, "step_id", 60);
  const title = str(formData, "title", 80);
  const description = str(formData, "description", 400);
  if (title.length < 2) return { error: t.path.err.title };
  const blockedEdit = await moderationError(t, [title, description]);
  if (blockedEdit) return { error: blockedEdit };
  const { supabase, step } = await ownStep(stepId);
  if (!step) return { error: t.path.err.notFound };
  const { error } = await supabase.from("path_steps").update({ title, description }).eq("id", step.id);
  if (error) return { error: t.path.err.save };
  revalidatePath("/path");
  return { ok: true, message: t.path.stepSaved };
}

export async function addStep(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { t } = await getT();
  const title = str(formData, "title", 80);
  if (title.length < 2) return { error: t.path.err.title };
  const blockedAdd = await moderationError(t, [title, str(formData, "description", 400)]);
  if (blockedAdd) return { error: blockedAdd };
  const { data: path } = await supabase.from("paths").select("id").eq("user_id", user.id).single();
  if (!path) return { error: t.path.err.noPath };
  const { data: last } = await supabase
    .from("path_steps")
    .select("position")
    .eq("path_id", path.id)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("path_steps").insert({
    path_id: path.id,
    position: (last?.position ?? 0) + 1,
    title,
    description: str(formData, "description", 400),
  });
  if (error) return { error: t.path.err.add };
  revalidatePath("/path");
  return { ok: true };
}

export async function deleteStep(stepId: string) {
  const { supabase, step } = await ownStep(stepId);
  if (!step) return;
  await supabase.from("path_steps").delete().eq("id", step.id);
  revalidatePath("/path");
  revalidatePath("/dashboard");
}

export async function moveStep(stepId: string, direction: "up" | "down") {
  const { supabase, step } = await ownStep(stepId);
  if (!step) return;
  const { data: steps } = await supabase
    .from("path_steps")
    .select("id, position")
    .eq("path_id", step.path_id)
    .order("position");
  if (!steps) return;
  const idx = steps.findIndex((s) => s.id === step.id);
  const swapWith = direction === "up" ? steps[idx - 1] : steps[idx + 1];
  if (!swapWith) return;
  const mine = steps[idx];
  await supabase.from("path_steps").update({ position: swapWith.position }).eq("id", mine.id);
  await supabase.from("path_steps").update({ position: mine.position }).eq("id", swapWith.id);
  revalidatePath("/path");
}
