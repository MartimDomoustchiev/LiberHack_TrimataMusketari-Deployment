import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyEmailChange } from "@/lib/email-change";

/**
 * Applies a confirmed email change. The link must be valid and unexpired, the person must be signed in as
 * the account it was issued for, and the account must still have the old address (so it works once).
 */
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const token = form.get("token");
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const claims = typeof token === "string" && secret ? verifyEmailChange(token, secret) : null;
  if (!claims) return NextResponse.redirect(new URL("/settings?emailChange=expired", request.url), 303);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    // sign in first, then come back to the same link
    const back = `/auth/email-change?token=${encodeURIComponent(token as string)}`;
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(back)}`, request.url), 303);
  }
  if (user.id !== claims.uid || (user.email ?? "").toLowerCase() !== claims.from) {
    return NextResponse.redirect(new URL("/settings?emailChange=expired", request.url), 303);
  }

  const { error } = await createAdminClient().auth.admin.updateUserById(user.id, { email: claims.to, email_confirm: true });
  if (error) {
    console.error("[email change]", error.code ?? error.message);
    const taken = /already|exists|registered/i.test(error.message);
    return NextResponse.redirect(new URL(`/settings?emailChange=${taken ? "taken" : "failed"}`, request.url), 303);
  }
  return NextResponse.redirect(new URL("/settings?emailChange=done", request.url), 303);
}
