import type { ReactNode } from "react";
import { notFound, redirect } from "next/navigation";
import { getOptionalUser } from "@/lib/session";
import { isV3Enabled } from "@/lib/compat/contracts-shim";

/**
 * The first checks of /career, in the layout on purpose. `loading.tsx` (next to this file) makes the page stream, and a
 * response that has started streaming always has status 200 and can only redirect from the browser, so inside the page:
 * - `notFound()` would give a 200 with the not-found screen (a soft 404), and
 * - a signed-out visitor would be sent to /login by a streamed redirect, without `?next=` (the proxy adds it only for the
 *   paths in PROTECTED, and /career is not in that list yet).
 * A layout is outside that loading boundary, so here the flag gives a real 404 and a signed-out visitor a real redirect
 * that remembers the way back, before anything is streamed.
 * This is NOT the security check: a layout is not a security boundary. The page still checks the flag, the sign-in and
 * onboarding itself (`requireV3Page`), and every server action does its own checks.
 */
export default async function CareerLayout({ children }: { children: ReactNode }) {
  if (!isV3Enabled()) notFound();
  // one extra sign-in lookup per /career load (memoized per request, but nothing else in this route asks for it: the page makes its own)
  const { user } = await getOptionalUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/career")}`);
  return children;
}
