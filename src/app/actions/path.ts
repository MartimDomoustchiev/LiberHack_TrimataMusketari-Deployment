"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { str, type ActionState } from "@/lib/form";
import { takeAiQuota } from "@/lib/ai/usage";
import { generatePath, MAX_DREAM_LENGTH, translateSteps } from "@/lib/ai/path";
import { replacePath, stepsToTranslate } from "@/lib/paths";
import { moderationError } from "@/lib/moderation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    const { count } = await supabase.from("paths").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("is_active", true);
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

/** Translates the steps that are in another language than the site, keeping progress and attached achievements. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the (prev state, form data) signature is what useActionState passes
export async function translatePathAction(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const { supabase, user } = await requireUser();
  const { lang, t } = await getT();
  const { data: path } = await supabase.from("paths").select("id").eq("user_id", user.id).eq("is_active", true).maybeSingle();
  if (!path) return { error: t.path.err.noPath };
  const { data: steps } = await supabase.from("path_steps").select("id, title, description").eq("path_id", path.id);
  const todo = stepsToTranslate(steps ?? [], lang).slice(0, 12);
  if (todo.length === 0) return { ok: true, message: t.path.translate.done };

  const quota = await takeAiQuota(supabase, user.id, "path", t);
  if (!quota.ok) return { error: quota.message };
  const out = await translateSteps(todo, t);
  if (!out) return { error: t.path.translate.busy };

  // only the steps that were sent are changed, and only inside this person's own path
  const saves = await Promise.all(
    out.map((s) => supabase.from("path_steps").update({ title: s.title, description: s.description }).eq("id", s.id).eq("path_id", path.id)),
  );
  revalidatePath("/path");
  if (saves.every((r) => r.error)) return { error: t.path.err.save };
  return { ok: true, message: t.path.translate.done };
}

/** "Not now" on the translate banner: hidden until the site language changes. */
export async function dismissPathTranslation() {
  const { lang } = await getT();
  (await cookies()).set("path_translate_dismissed", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/path");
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
  const { data: path } = await supabase.from("paths").select("id").eq("user_id", user.id).eq("is_active", true).single();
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

/** Makes one of the person's paths the active one: the path page, Work, the dashboard and the profile show it. */
export async function activatePath(pathId: string) {
  const { supabase } = await requireUser();
  if (!UUID.test(pathId)) return;
  const { error } = await supabase.rpc("activate_path", { p_path: pathId });
  if (error) return;
  revalidatePath("/path");
  revalidatePath("/career");
  revalidatePath("/dashboard");
}

/** Deletes one of the person's paths, with its steps, chapters and lessons. The newest other path becomes the active one. */
export async function deletePath(pathId: string) {
  const { supabase, user } = await requireUser();
  if (!UUID.test(pathId)) return;
  await supabase.from("paths").delete().eq("id", pathId).eq("user_id", user.id);
  revalidatePath("/path");
  revalidatePath("/career");
  revalidatePath("/dashboard");
}

/** Opens one of the person's paths: it becomes the active path and the path page shows it. */
export async function openPath(pathId: string) {
  const { supabase } = await requireUser();
  if (!UUID.test(pathId)) return;
  const { error } = await supabase.rpc("activate_path", { p_path: pathId });
  if (error) return;
  revalidatePath("/path");
  revalidatePath("/career");
  redirect("/path");
}
