"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site-url";
import { afterSignInTarget } from "@/lib/safe-next";
import { RECOVERY_COOKIE } from "@/lib/recovery";
import { signEmailChange } from "@/lib/email-change";
import { moderationError } from "@/lib/moderation";
import { NAME_PART_MAX, checkNameParts, joinName } from "@/lib/names";
import { passwordProblem } from "@/lib/password";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { authUserStatus, emailAllowed } from "@/lib/email/limits";
import { renderAuthEmail, type AuthEmailKind } from "@/lib/email/templates";
import type { Dict, Lang } from "@/lib/i18n/dictionaries";

function password(formData: FormData, key = "password") {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/**
 * Link to OUR website (never Supabase's domain, never a Vercel deployment URL).
 * /auth/confirm shows a button that verifies the token, so email scanners that open links
 * can't use it up, and it works on any device.
 */
function confirmLink(hashedToken: string, type: string, next: string) {
  const params = new URLSearchParams({ token_hash: hashedToken, type, next });
  return `${siteUrl()}/auth/confirm?${params.toString()}`;
}

/**
 * On the live site we never fall back to Supabase's own emails (wrong branding, tiny rate limit).
 * Locally, without Resend, Supabase's emails are fine for development.
 */
function supabaseFallbackAllowed(): boolean {
  if (process.env.VERCEL) {
    console.error("[email] RESEND_API_KEY and SUPABASE_SERVICE_ROLE_KEY must be set on Vercel; not sending Supabase emails");
    return false;
  }
  return true;
}

/** Supabase error messages are English and technical; show our own text instead. */
function authError(t: Dict, error: { code?: string; message?: string; status?: number }): string {
  const code = error.code ?? "";
  const msg = error.message ?? "";
  if (code === "same_password" || /different from the old/i.test(msg)) return t.auth.err.samePassword;
  if (code === "weak_password" || /weak|pwned|leaked/i.test(msg)) return t.auth.err.weakPassword;
  if (code.includes("rate_limit") || error.status === 429 || /rate limit/i.test(msg)) return t.auth.err.tooMany;
  if (code === "email_address_invalid" || /invalid.*email/i.test(msg)) return t.auth.err.email;
  console.error("[auth]", code || error.status, msg);
  return t.auth.err.generic;
}

async function sendAuthEmail(kind: AuthEmailKind, lang: Lang, to: string, name: string, link: string) {
  const email = renderAuthEmail(kind, lang, { name, link, siteUrl: siteUrl() });
  return sendEmail({ to, ...email });
}

/** Sign-in link for an existing account (opening it also confirms an unconfirmed email). */
async function sendSignInLink(lang: Lang, email: string): Promise<boolean> {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties) return false;
  const name = (data.user?.user_metadata?.full_name as string | undefined) ?? "";
  const link = confirmLink(data.properties.hashed_token, data.properties.verification_type || "magiclink", "/dashboard");
  const sent = await sendAuthEmail("signin", lang, email, name, link);
  if (!sent.ok) console.error("sign-in email failed", sent.error);
  return sent.ok;
}

const checkEmailPage = (email: string) => `/auth/check-email?email=${encodeURIComponent(email)}`;

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const schema = z.object({
    email: z.string().email(t.auth.err.email),
    password: z.string().min(8, t.auth.err.password).max(72, t.auth.err.password),
    role: z.enum(["youth", "experienced", "employer"], { message: t.auth.err.role }),
  });
  const parsed = schema.safeParse({
    email: str(formData, "email", 200).toLowerCase(),
    password: password(formData),
    role: str(formData, "role", 20),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, role } = parsed.data;
  const pwProblem = passwordProblem(parsed.data.password);
  if (pwProblem) return { error: pwProblem === "common" ? t.auth.err.passwordCommon : t.auth.err.passwordWeak };
  // first, middle (optional) and last name, each checked on its own
  const nameCheck = checkNameParts({
    first: str(formData, "first_name", NAME_PART_MAX + 1),
    middle: str(formData, "middle_name", NAME_PART_MAX + 1),
    last: str(formData, "last_name", NAME_PART_MAX + 1),
  });
  if (!nameCheck.ok) {
    const p = t.profileActions;
    return { error: nameCheck.part === "first" ? p.errNameFirst : nameCheck.part === "middle" ? p.errNameMiddle : p.errNameLast };
  }
  const full_name = joinName(nameCheck.parts);
  const nameMeta = { first_name: nameCheck.parts.first, middle_name: nameCheck.parts.middle, last_name: nameCheck.parts.last };
  const blockedName = await moderationError(t, [full_name]);
  if (blockedName) return { error: blockedName };

  if (emailConfigured()) {
    if (!(await emailAllowed(email))) return { error: t.auth.err.tooMany };
    const admin = createAdminClient();

    // An account already exists for this email (confirmed or not): send a sign-in link for THAT
    // account, without revealing that it exists. Never replace its password: otherwise someone could
    // sign up with another person's pending email and know the password once that person confirms.
    const existing = await authUserStatus(email);
    if (existing && existing !== "none") {
      await sendSignInLink(lang, email);
      redirect(checkEmailPage(email));
    }

    // Our own branded email: Supabase creates the account and the token, but sends nothing.
    const { data, error } = await admin.auth.admin.generateLink({
      type: "signup",
      email,
      password: parsed.data.password,
      options: { data: { role, full_name, ...nameMeta } },
    });
    if (error) {
      // (before migration 7 we can't check first) email already registered: send a sign-in link instead
      if (/already|exists|registered/i.test(error.message)) {
        await sendSignInLink(lang, email);
        redirect(checkEmailPage(email));
      }
      return { error: authError(t, error) };
    }
    const link = confirmLink(data.properties.hashed_token, data.properties.verification_type || "signup", "/dashboard");
    const sent = await sendAuthEmail("confirm", lang, email, full_name, link);
    if (!sent.ok) {
      console.error("verification email failed", sent.error);
      return { error: t.auth.err.emailFailed };
    }
    redirect(checkEmailPage(email));
  }

  // Fallback (local development without Resend): Supabase's own email, still linking to our website.
  if (!supabaseFallbackAllowed()) return { error: t.auth.err.emailFailed };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password: parsed.data.password,
    options: { data: { role, full_name, ...nameMeta }, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  if (error) return { error: authError(t, error) };
  redirect(checkEmailPage(email));
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
  const email = str(formData, "email", 200);
  const pw = password(formData);
  if (!email || !pw) return { error: t.auth.err.missing };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
  if (error) {
    if (/not confirmed/i.test(error.message) || error.code === "email_not_confirmed") return { error: t.auth.err.notConfirmed };
    if (error.status === 429 || /rate limit/i.test(error.message)) return { error: t.auth.err.tooMany };
    return { error: t.auth.err.credentials };
  }
  // back to the page the person wanted to open before signing in
  // a reset-link permission from an earlier session must not carry over to this one
  (await cookies()).delete(RECOVERY_COOKIE);
  redirect(afterSignInTarget(str(formData, "next", 400)));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  (await cookies()).delete(RECOVERY_COOKIE);
  redirect("/");
}

export async function resendVerification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const email = str(formData, "email", 200).toLowerCase();
  if (!email) return { error: t.auth.err.missingEmail };

  if (emailConfigured()) {
    if (!(await emailAllowed(email))) return { error: t.auth.err.tooMany };
    // Only accounts that exist get an email; the answer is the same either way, so emails can't be probed.
    const status = await authUserStatus(email);
    if (status !== "none") await sendSignInLink(lang, email);
    return { ok: true, message: t.auth.resent };
  }
  if (!supabaseFallbackAllowed()) return { error: t.auth.err.emailFailed };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${siteUrl()}/auth/callback` } });
  if (error) return { error: authError(t, error) };
  return { ok: true, message: t.auth.resent };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const email = str(formData, "email", 200).toLowerCase();
  if (!z.string().email().safeParse(email).success) return { error: t.auth.err.email };

  if (emailConfigured()) {
    if (!(await emailAllowed(email))) return { error: t.auth.err.tooMany };
    const status = await authUserStatus(email);
    if (status !== "none") {
      const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email });
      if (!error && data.properties) {
        const name = (data.user?.user_metadata?.full_name as string | undefined) ?? "";
        const link = confirmLink(data.properties.hashed_token, data.properties.verification_type || "recovery", "/reset-password");
        const sent = await sendAuthEmail("reset", lang, email, name, link);
        if (!sent.ok) console.error("reset email failed", sent.error);
      }
    }
    // Same answer whether or not the account exists, so emails can't be probed.
    return { ok: true, message: t.auth.resetSent };
  }

  if (!supabaseFallbackAllowed()) return { error: t.auth.err.emailFailed };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/callback?next=/reset-password` });
  return { ok: true, message: t.auth.resetSent };
}

export async function updatePassword(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
  const pw = password(formData);
  if (pw.length < 8 || pw.length > 72) return { error: t.auth.err.password };
  const pwProblem = passwordProblem(pw);
  if (pwProblem) return { error: pwProblem === "common" ? t.auth.err.passwordCommon : t.auth.err.passwordWeak };
  if (pw !== password(formData, "confirm")) return { error: t.auth.err.mismatch };

  // only after a password-reset link was used (Settings has its own form that asks for the current password)
  const jar = await cookies();
  if (!jar.get(RECOVERY_COOKIE)) return { error: t.auth.err.resetExpired };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: t.auth.err.resetExpired };

  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return { error: authError(t, error) };
  jar.delete(RECOVERY_COOKIE);
  // anyone who had this account open elsewhere (for example with the old password) is signed out
  await supabase.auth.signOut({ scope: "others" });
  redirect("/dashboard");
}

/**
 * Changes the sign-in email. The confirmation link goes to the NEW address, as our branded email
 * (not Supabase's). The current password is asked again, so a stolen session alone can't move the account.
 */
export async function requestEmailChange(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const newEmail = str(formData, "email", 200).toLowerCase();
  if (!z.string().email().safeParse(newEmail).success) return { error: t.auth.err.email };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) redirect("/login");
  const currentEmail = user.email.toLowerCase();
  if (newEmail === currentEmail) return { error: t.settings.errEmailSame };

  const { error: signInError } = await supabase.auth.signInWithPassword({ email: currentEmail, password: password(formData) });
  if (signInError) return { error: t.settings.errWrongPassword };

  if (!emailConfigured()) {
    // local development without Resend: Supabase's own email (never on the live site)
    if (!supabaseFallbackAllowed()) return { error: t.auth.err.emailFailed };
    const { error } = await supabase.auth.updateUser({ email: newEmail });
    if (error) return { error: authError(t, error) };
    return { ok: true, message: t.settings.emailSent };
  }

  if (!(await emailAllowed(newEmail))) return { error: t.auth.err.tooMany };
  const taken = await authUserStatus(newEmail);
  if (taken && taken !== "none") return { error: t.settings.errEmailTaken };
  // Our own signed link (see lib/email-change.ts): Supabase's change links need a second confirmation from the
  // old address on projects with "Secure email change", and cannot be finished from a single email.
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) {
    console.error("email change: SUPABASE_SERVICE_ROLE_KEY is not set");
    return { error: t.auth.err.generic };
  }
  const token = signEmailChange({ uid: user.id, from: currentEmail, to: newEmail }, secret);
  const link = `${siteUrl()}/auth/email-change?token=${encodeURIComponent(token)}`;
  const name = (user.user_metadata?.full_name as string | undefined) ?? "";
  const sent = await sendAuthEmail("email_change", lang, newEmail, name, link);
  if (!sent.ok) {
    console.error("email change email failed", sent.error);
    return { error: t.auth.err.emailFailed };
  }
  return { ok: true, message: t.settings.emailSent };
}
