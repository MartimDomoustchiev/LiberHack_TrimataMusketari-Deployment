import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { PROTECTED, PROTECTED_PATTERNS } from "@/lib/routes";
import { safeNext } from "@/lib/safe-next";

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
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(p + "/")) || PROTECTED_PATTERNS.some((re) => re.test(path));

  // a redirect must carry the session cookies refreshed above, or the person is signed out at random
  const redirectTo = (target: URL) => {
    const redirect = NextResponse.redirect(target);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (!user && isProtected) {
    // come back to this page after signing in
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path + request.nextUrl.search);
    return redirectTo(url);
  }

  // already signed in: the sign-in and sign-up forms have no use (/forgot-password stays open: it is
  // the only way to recover a forgotten current password from Settings)
  if (user && (path === "/login" || path === "/signup")) {
    const next = safeNext(request.nextUrl.searchParams.get("next"));
    const target = /^\/(login|signup|auth)\b/.test(next) ? "/dashboard" : next;
    return redirectTo(new URL(target, request.url));
  }

  return response;
}

export const config = {
  // Skipped: static files, Stripe webhooks (signed by Stripe), CSP reports, robots.txt and sitemap.xml.
  // None of them needs a session, so they skip the Supabase round trip.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|api/stripe|api/csp-report|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
