"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { str, type ActionState } from "@/lib/form";
import { getT } from "@/lib/i18n/server";

async function siteOrigin() {
  const h = await headers();
  return h.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
}

function password(formData: FormData, key = "password") {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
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

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { role: parsed.data.role, full_name: parsed.data.full_name },
      emailRedirectTo: `${await siteOrigin()}/auth/callback`,
    },
  });
  if (error) return { error: error.message };

  redirect(`/auth/check-email?email=${encodeURIComponent(parsed.data.email)}`);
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
  const { t } = await getT();
  const email = str(formData, "email", 200);
  if (!email) return { error: t.auth.err.missingEmail };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: `${await siteOrigin()}/auth/callback` },
  });
  if (error) return { error: error.message };
  return { ok: true, message: t.auth.resent };
}

export async function requestPasswordReset(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { t } = await getT();
  const email = str(formData, "email", 200);
  if (!z.string().email().safeParse(email).success) return { error: t.auth.err.email };
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/callback?next=/reset-password`,
  });
  // Same answer whether or not the account exists, so emails can't be probed.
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
