import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isV3Enabled } from "@/lib/contracts/flags";
import { PROTECTED, PROTECTED_PATTERNS, V3_ROUTES } from "@/lib/routes";
import { afterSignInTarget } from "@/lib/safe-next";

/** Refresh the session and redirect visitors from pages that require an account. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  // Refreshes the session cookie. Optimistic redirect only; every page and action re-checks.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const matchesPath = (root: string) => path === root || path.startsWith(root + "/");

  // Rewrites and redirects must carry the session cookies refreshed above.
  const withSessionCookies = (target: NextResponse) => {
    for (const cookie of response.cookies.getAll()) target.cookies.set(cookie);
    return target;
  };

  const isInterviewPreview = path === "/interview/interview-preview";
  const hideInterviewPreview = isInterviewPreview && process.env.NODE_ENV === "production";
  if (hideInterviewPreview || (!isV3Enabled() && V3_ROUTES.some(matchesPath))) {
    // Use the same localized 404 as an unmatched URL.
    return withSessionCookies(NextResponse.rewrite(new URL("/404", request.url), { request }));
  }

  const isProtected = PROTECTED.some(matchesPath) || PROTECTED_PATTERNS.some((re) => re.test(path));
  if (!user && isProtected && !isInterviewPreview) {
    // come back to this page after signing in
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path + request.nextUrl.search);
    return withSessionCookies(NextResponse.redirect(url));
  }

  // already signed in: the sign-in and sign-up forms have no use (/forgot-password stays open: it is
  // the only way to recover a forgotten current password from Settings)
  if (user && (path === "/login" || path === "/signup")) {
    const target = afterSignInTarget(request.nextUrl.searchParams.get("next"));
    return withSessionCookies(NextResponse.redirect(new URL(target, request.url)));
  }

  return response;
}

export const config = {
  // Skipped: static files, Stripe webhooks (signed by Stripe), CSP reports, robots.txt and sitemap.xml.
  // None of them needs a session, so they skip the Supabase round trip.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/stripe|api/csp-report|api/mobile|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
