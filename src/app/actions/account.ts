"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe";
import type { ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { IMAGE_EXTENSION, IMAGE_HEAD_BYTES, detectImageType } from "@/lib/image";
import { passwordProblem } from "@/lib/password";

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_BUCKET = "avatars";

/** Deletes every photo in the user's folder except `keep` (a storage path like "<id>/<file>"). */
async function removeAvatarFiles(supabase: SupabaseClient, userId: string, keep?: string) {
  const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(userId, { limit: 100 });
  const stale = (files ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (stale.length > 0) await supabase.storage.from(AVATAR_BUCKET).remove(stale);
}

/** Uploads a new profile photo (a real JPEG, PNG or WebP image, up to 2 MB) and makes it the profile photo. */
export async function uploadAvatar(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();

  const file = formData.get("avatar");
  if (!(file instanceof File) || file.size === 0) return { error: t.settings.errPhotoType };
  if (file.size > AVATAR_MAX_BYTES) return { error: t.settings.errPhotoSize };
  // what the file IS, from its content: the name and the type the browser reports can be faked
  const type = detectImageType(new Uint8Array(await file.slice(0, IMAGE_HEAD_BYTES).arrayBuffer()));
  if (!type) return { error: t.settings.errPhotoType };
  const ext = IMAGE_EXTENSION[type];

  // a new file name each time, so browsers never show an old photo from cache
  const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, { contentType: type, cacheControl: "3600", upsert: false });
  if (uploadError) {
    console.error("avatar upload failed", uploadError.message);
    return { error: t.settings.errPhotoFailed };
  }

  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", user.id);
  if (error) {
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
    return { error: t.settings.errPhotoFailed };
  }
  if (profile.avatar_path && profile.avatar_path !== path) {
    await supabase.storage.from(AVATAR_BUCKET).remove([profile.avatar_path]);
  }
  revalidatePath("/", "layout");
  return { ok: true, message: t.settings.photoSaved };
}

/** Removes the profile photo; initials are shown again. */
export async function removeAvatar() {
  const { supabase, user, profile } = await requireUser();
  const { t } = await getT();
  const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", user.id);
  if (error) return { error: t.settings.errPhotoFailed };
  if (profile.avatar_path) await supabase.storage.from(AVATAR_BUCKET).remove([profile.avatar_path]);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Passwords are read as typed: no trimming, no cutting. */
function rawPassword(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** Changes the password after checking the current one (a stolen session alone is not enough). */
export async function changePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
  const current = rawPassword(formData, "current_password");
  const next = rawPassword(formData, "new_password");
  if (next.length < 8 || next.length > 72) return { error: t.auth.err.password };
  const problem = passwordProblem(next);
  if (problem) return { error: problem === "common" ? t.auth.err.passwordCommon : t.auth.err.passwordWeak };
  if (next !== rawPassword(formData, "confirm_password")) return { error: t.auth.err.mismatch };

  const { supabase, user } = await requireUser();
  if (!user.email) redirect("/login");
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password: current });
  if (signInError) return { error: t.settings.errWrongPassword };

  const { error } = await supabase.auth.updateUser({ password: next });
  if (error) {
    if (error.code === "same_password") return { error: t.auth.err.samePassword };
    if (error.code === "weak_password") return { error: t.auth.err.weakPassword };
    console.error("password change failed", error.code ?? error.message);
    return { error: t.auth.err.generic };
  }
  return { ok: true, message: t.settings.passwordSaved };
}

/**
 * Deletes the account and everything in it (profile, path, achievements, messages, applications,
 * photos). A Premium subscription left from before everything became free is cancelled first.
 */
export async function deleteAccount() {
  const { supabase, user, profile } = await requireUser();

  const stripe = getStripe();
  if (stripe && profile.stripe_subscription_id) {
    try {
      await stripe.subscriptions.cancel(profile.stripe_subscription_id);
    } catch (err) {
      // already cancelled: nothing left to stop
      if ((err as { code?: string }).code !== "resource_missing") {
        console.error("cancel subscription before account delete failed", err);
        redirect("/settings?deleteFailed=1");
      }
    }
  }

  // photos first (needs the person's own session), then the account; the person stays signed in if it fails
  await removeAvatarFiles(supabase, user.id);
  const { error } = await createAdminClient().auth.admin.deleteUser(user.id);
  if (error) {
    console.error("account delete failed", error.message);
    redirect("/settings?deleteFailed=1");
  }
  // the account is gone: just drop the cookies here (no call to the server for a user that no longer exists)
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
