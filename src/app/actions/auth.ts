"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";
import { siteUrl } from "@/lib/site-url";
import { emailConfigured, sendEmail } from "@/lib/email/send";
import { renderAuthEmail, type AuthEmailKind } from "@/lib/email/templates";
import type { Lang } from "@/lib/i18n/dictionaries";

function password(formData: FormData, key = "password") {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/**
 * Link to OUR website (never Supabase's domain, never a Vercel deployment URL).
 * /auth/confirm verifies the token and signs the person in, on any device.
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

async function sendAuthEmail(kind: AuthEmailKind, lang: Lang, to: string, name: string, link: string) {
  const email = renderAuthEmail(kind, lang, { name, link, siteUrl: siteUrl() });
  return sendEmail({ to, ...email });
}

/** Sign-in link for an existing account (also confirms an unconfirmed email). */
async function sendSignInLink(lang: Lang, email: string): Promise<boolean> {
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties) return false;
  const name = (data.user?.user_metadata?.full_name as string | undefined) ?? "";
  const sent = await sendAuthEmail("signin", lang, email, name, confirmLink(data.properties.hashed_token, "magiclink", "/dashboard"));
  return sent.ok;
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const schema = z.object({
    email: z.string().email(t.auth.err.email),
    password: z.string().min(8, t.auth.err.password),
    full_name: z.string().min(2, t.auth.err.name).max(80),
    role: z.enum(["youth", "experienced", "employer"], { message: t.auth.err.role }),
  });
  const parsed = schema.safeParse({
    email: str(formData, "email", 200),
    password: password(formData),
    full_name: str(formData, "full_name", 80),
    role: str(formData, "role", 20),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { email, full_name, role } = parsed.data;

  if (emailConfigured()) {
    // Our own branded email: Supabase creates the account and the token, but sends nothing.
    const { data, error } = await createAdminClient().auth.admin.generateLink({
      type: "signup",
      email,
      password: parsed.data.password,
      options: { data: { role, full_name } },
    });
    if (error) {
      // Email already registered: send a sign-in link instead, without revealing that the account exists.
      if (/already|exists|registered/i.test(error.message)) {
        await sendSignInLink(lang, email);
        redirect(`/auth/check-email?email=${encodeURIComponent(email)}`);
      }
      return { error: error.message };
    }
    const sent = await sendAuthEmail("confirm", lang, email, full_name, confirmLink(data.properties.hashed_token, "signup", "/dashboard"));
    if (!sent.ok) {
      console.error("verification email failed", sent.error);
      return { error: t.auth.err.emailFailed };
    }
    redirect(`/auth/check-email?email=${encodeURIComponent(email)}`);
  }

  // Fallback (local development without Resend): Supabase's own email, still linking to our website.
  if (!supabaseFallbackAllowed()) return { error: t.auth.err.emailFailed };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password: parsed.data.password,
    options: { data: { role, full_name }, emailRedirectTo: `${siteUrl()}/auth/callback` },
  });
  if (error) return { error: error.message };
  redirect(`/auth/check-email?email=${encodeURIComponent(email)}`);
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
  const email = str(formData, "email", 200);
  const pw = password(formData);
  if (!email || !pw) return { error: t.auth.err.missing };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
  if (error) return { error: /not confirmed/i.test(error.message) ? t.auth.err.notConfirmed : t.auth.err.credentials };
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function resendVerification(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const email = str(formData, "email", 200);
  if (!email) return { error: t.auth.err.missingEmail };

  if (emailConfigured()) {
    await sendSignInLink(lang, email); // same answer either way, so emails can't be probed
    return { ok: true, message: t.auth.resent };
  }
  if (!supabaseFallbackAllowed()) return { error: t.auth.err.emailFailed };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: `${siteUrl()}/auth/callback` } });
  if (error) return { error: error.message };
  return { ok: true, message: t.auth.resent };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { lang, t } = await getT();
  const email = str(formData, "email", 200);
  if (!z.string().email().safeParse(email).success) return { error: t.auth.err.email };

  if (emailConfigured()) {
    const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "recovery", email });
    if (!error && data.properties) {
      const name = (data.user?.user_metadata?.full_name as string | undefined) ?? "";
      const sent = await sendAuthEmail("reset", lang, email, name, confirmLink(data.properties.hashed_token, "recovery", "/reset-password"));
      if (!sent.ok) console.error("reset email failed", sent.error);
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
  if (pw.length < 8) return { error: t.auth.err.password };
  if (pw !== password(formData, "confirm")) return { error: t.auth.err.mismatch };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: t.auth.err.resetExpired };

  const { error } = await supabase.auth.updateUser({ password: pw });
  if (error) return { error: error.message };
  redirect("/dashboard");
}
