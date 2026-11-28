import "server-only";
import { notFound } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireOnboarded } from "@/lib/session";
import { isV3Enabled } from "@/lib/compat/contracts-shim";

/**
 * Entry guard for every v3 page of the profile & jobs part (/career, /jobs, the onboarding LinkedIn step).
 * `/career` and `/jobs` are not in PROTECTED (src/lib/routes.ts) until Martin's Day 0 PR adds them, so each
 * page checks the flag and the sign-in itself: flag off -> 404, signed out -> /login, not onboarded -> /onboarding.
 */
export async function requireV3Page() {
  if (!isV3Enabled()) notFound();
  return requireOnboarded();
}

/** Same for server actions: they throw nothing, they answer with the stable ActionState shape. */
export function v3Disabled(): boolean {
  return !isV3Enabled();
}

/**
 * Entry guard for route handlers under src/app/api/jobs/**. Returns the signed-in user, or a ready 404 (flag off)
 * / 401 (signed out) response to return as is.
 */
export async function requireV3Api() {
  if (!isV3Enabled()) return { response: NextResponse.json({ error: "not-found" }, { status: 404 }) } as const;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { response: NextResponse.json({ error: "unauthorized" }, { status: 401 }) } as const;
  return { supabase, user } as const;
}
