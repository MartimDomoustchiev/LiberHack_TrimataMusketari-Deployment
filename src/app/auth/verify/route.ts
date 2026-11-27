import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { RECOVERY_COOKIE, recoveryCookieOptions } from "@/lib/recovery";

const TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * The button on /auth/confirm posts here. Verifying only on POST means link scanners in
 * email services (which open links with GET) can't use up the one-time token.
 * Works on any device, unlike the PKCE /auth/callback.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const tokenHash = form.get("token_hash");
  const type = form.get("type");
  const next = form.get("next");

  if (typeof tokenHash === "string" && tokenHash && typeof type === "string" && TYPES.includes(type as EmailOtpType)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type: type as EmailOtpType, token_hash: tokenHash });
    if (!error) {
      const response = NextResponse.redirect(new URL(safeNext(typeof next === "string" ? next : null), request.url), 303);
      // a used reset link lets this browser set a new password once, without the old one
      if (type === "recovery") response.cookies.set(RECOVERY_COOKIE, "1", recoveryCookieOptions);
      return response;
    }
    console.warn("[auth] verify failed:", error.code ?? error.message);
  }
  // an expired or used reset link: say so on the page where a new one is requested
  if (type === "recovery") return NextResponse.redirect(new URL("/forgot-password?error=expired", request.url), 303);
  return NextResponse.redirect(new URL("/login?verify=failed", request.url), 303);
}
