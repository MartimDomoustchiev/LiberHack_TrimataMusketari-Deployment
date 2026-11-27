import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = [
  "/dashboard",
  "/onboarding",
  "/path",
  "/log",
  "/cv",
  "/discover",
  "/messages",
  "/settings",
  "/network",
  "/billing",
  "/admin",
  "/profile",
  "/applications",
  "/listings",
];

// pages inside public sections that still need an account
const PROTECTED_PATTERNS = [/^\/internships\/[^/]+\/apply\/?$/];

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

  if (!user && isProtected) {
    // come back to this page after signing in
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // (api/stripe: webhooks are signed by Stripe and need no session refresh, so skip the Supabase round trip)
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/stripe|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
