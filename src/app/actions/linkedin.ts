"use server";

import { revalidatePath } from "next/cache";
import { emailAllowed } from "@/lib/email/limits";
import { sendEmail } from "@/lib/email/send";
import { getT } from "@/lib/i18n/server";
import { linkedinStrings } from "@/lib/i18n/linkedin";
import { str, type ActionState } from "@/lib/form";
import { linkedinConfirmMail } from "@/lib/linkedin/mail";
import { extractLinkedInUsername } from "@/lib/linkedin/url";
import { CONFIRM_TTL_MS, checksLeft, isEmail } from "@/lib/linkedin/verify";
import { emailLinksTo, hashConfirmToken, newConfirmToken, profileExists } from "@/lib/linkedin/verify-server";
import { requireUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/site-url";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Paid checks of the person in the last 24 hours (every call counts, see CHECKS_PER_DAY). */
async function checksToday(admin: ReturnType<typeof createAdminClient>, userId: string): Promise<number> {
  const { count } = await admin.from("linkedin_attempts").select("id", { count: "exact", head: true })
    .eq("user_id", userId).gte("created_at", new Date(Date.now() - DAY_MS).toISOString());
  return count ?? 0;
}

async function recordCheck(admin: ReturnType<typeof createAdminClient>, userId: string) {
  await admin.from("linkedin_attempts").insert({ user_id: userId });
}

/** Step 1: the person gives a LinkedIn profile link; the profile actor checks that it exists. */
export async function linkLinkedin(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireUser();
  const { lang } = await getT();
  const L = linkedinStrings(lang);
  const username = extractLinkedInUsername(str(formData, "url", 300));
  if (!username) return { error: L.errUrl };

  const admin = createAdminClient();
  if (!checksLeft(await checksToday(admin, user.id))) return { error: L.errTooMany };
  await recordCheck(admin, user.id);

  const check = await profileExists(username);
  if (!check.ok) return { error: check.error === "not-found" ? L.errNotFound : L.errUnreachable };

  const { error } = await admin.from("profiles").update({ linkedin_username: username, linkedin_verified_at: null }).eq("id", user.id);
  if (error) return { error: L.errSave };
  revalidatePath(`/profile/${user.id}`);
  return { ok: true, message: L.urlSaved };
}

/**
 * Step 2: the email the person uses with LinkedIn must belong to the saved profile. Then a confirmation link goes to that
 * email. The email is used for the mail only: it is not stored.
 */
export async function requestLinkedinConfirmation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user } = await requireUser();
  const { lang } = await getT();
  const L = linkedinStrings(lang);
  const email = str(formData, "email", 254).trim();
  if (!isEmail(email)) return { error: L.errEmail };

  const admin = createAdminClient();
  const { data: row } = await admin.from("profiles").select("linkedin_username").eq("id", user.id)
    .maybeSingle<{ linkedin_username: string | null }>();
  const username = row?.linkedin_username;
  if (!username) return { error: L.errNoUrl };

  if (!checksLeft(await checksToday(admin, user.id))) return { error: L.errTooMany };
  if (!(await emailAllowed(email))) return { error: L.errTooMany };
  await recordCheck(admin, user.id);

  const lookup = await emailLinksTo(email, username);
  if (!lookup.ok) return { error: L.errUnreachable };
  if (!lookup.match) return { error: L.errNoMatch };

  const token = newConfirmToken();
  const hash = hashConfirmToken(token);
  const { error } = await admin.from("linkedin_confirmations").insert({
    token_hash: hash,
    user_id: user.id,
    username,
    expires_at: new Date(Date.now() + CONFIRM_TTL_MS).toISOString(),
  });
  if (error) return { error: L.errSave };

  const link = `${siteUrl()}/linkedin/confirm?token=${token}`;
  const sent = await sendEmail({ to: email, ...linkedinConfirmMail(lang, link) });
  if (!sent.ok) {
    await admin.from("linkedin_confirmations").delete().eq("token_hash", hash);
    return { error: L.errSend };
  }
  return { ok: true, message: L.sent };
}

/** The link from the email: the person presses the button (a mail scanner that opens the link does not confirm it). */
export async function confirmLinkedinToken(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang } = await getT();
  const L = linkedinStrings(lang);
  const token = str(formData, "token", 200);
  if (!token) return { error: L.errInvalid };

  const admin = createAdminClient();
  const hash = hashConfirmToken(token);
  const { data: row } = await admin.from("linkedin_confirmations").select("user_id, username, expires_at").eq("token_hash", hash)
    .maybeSingle<{ user_id: string; username: string; expires_at: string }>();
  if (!row) return { error: L.errInvalid };
  // used once, whatever the outcome
  await admin.from("linkedin_confirmations").delete().eq("token_hash", hash);
  if (Date.parse(row.expires_at) < Date.now()) return { error: L.errExpired };

  const { data: updated } = await admin.from("profiles")
    .update({ linkedin_verified_at: new Date().toISOString() })
    .eq("id", row.user_id).eq("linkedin_username", row.username).select("id");
  if (!updated?.length) return { error: L.errChanged };
  revalidatePath(`/profile/${row.user_id}`);
  return { ok: true, message: L.confirmed };
}

/** Disconnects the LinkedIn profile from the account. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the (prev state, form data) signature is what useActionState passes
export async function unlinkLinkedin(_prev: ActionState, _formData: FormData): Promise<ActionState> {
  const { user } = await requireUser();
  const { lang } = await getT();
  const L = linkedinStrings(lang);
  const admin = createAdminClient();
  const { error } = await admin.from("profiles").update({ linkedin_username: null, linkedin_verified_at: null }).eq("id", user.id);
  if (error) return { error: L.errSave };
  await admin.from("linkedin_confirmations").delete().eq("user_id", user.id);
  revalidatePath(`/profile/${user.id}`);
  return { ok: true, message: L.unlinked };
}
