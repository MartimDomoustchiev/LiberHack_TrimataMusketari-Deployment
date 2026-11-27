import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";
import { RECOVERY_COOKIE, recoveryCookieOptions } from "@/lib/recovery";

// Landing point of the verification email link: exchanges the code for a session.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const next = safeNext(searchParams.get("next"));
      const response = NextResponse.redirect(`${origin}${next}`);
      if (next === "/reset-password") response.cookies.set(RECOVERY_COOKIE, "1", recoveryCookieOptions);
      return response;
    }
  }
  if (safeNext(searchParams.get("next")) === "/reset-password") return NextResponse.redirect(`${origin}/forgot-password?error=expired`);
  return NextResponse.redirect(`${origin}/login?verify=failed`);
}
