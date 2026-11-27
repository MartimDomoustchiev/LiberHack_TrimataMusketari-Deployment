import { createServerClient } from "@supabase/ssr";
import { createClient as createTokenClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { mobileContext } from "@/lib/mobile-context";

export async function createClient(): Promise<SupabaseClient> {
  // The phone app (via /api/mobile): act as the user of the access token it sent. Only the access token:
  // the server never sees or refreshes the app's refresh token, so the app's own session stays valid.
  const mobile = mobileContext();
  if (mobile) return clientForToken(mobile.token);

  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component: the proxy refreshes the session instead.
          }
        },
      },
    },
  );
}

/** A client whose database calls run as the token's user (row-level security applies as usual). */
function clientForToken(token: string): SupabaseClient {
  const client = createTokenClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // auth.getUser() normally reads a stored session; here it asks Supabase Auth to verify the token itself
  const getUser = client.auth.getUser.bind(client.auth);
  client.auth.getUser = (jwt?: string) => getUser(jwt ?? token);
  return client;
}
