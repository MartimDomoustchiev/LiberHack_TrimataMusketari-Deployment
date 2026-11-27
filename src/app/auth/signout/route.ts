import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Signs out and goes to the sign-in page. Used when someone is signed in but has no profile row
 * (a page can't clear cookies itself): without this they would bounce between /login and /dashboard.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/login", request.url));
}
