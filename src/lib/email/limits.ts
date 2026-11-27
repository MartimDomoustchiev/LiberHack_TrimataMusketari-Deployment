import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 32);

async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/**
 * Rate limit for outgoing emails: per address (hashed, no personal data stored) and per IP.
 * Allows sending if the limiter isn't installed yet (before migration 7).
 */
export async function emailAllowed(email: string): Promise<boolean> {
  const admin = createAdminClient();
  const take = async (key: string, limit: number, minutes: number) => {
    const { data, error } = await admin.rpc("take_email_quota", { p_key: key, p_limit: limit, p_window_minutes: minutes });
    if (error) {
      console.warn("[email] rate limiter unavailable:", error.message);
      return true;
    }
    return data === true;
  };
  if (!(await take(`ip:${hash(await clientIp())}`, 30, 60))) return false;
  return take(`addr:${hash(email.trim().toLowerCase())}`, 4, 30);
}

/** Does an account exist for this email, and is it confirmed? null when unknown (before migration 7). */
export async function authUserStatus(email: string): Promise<{ id: string; confirmed: boolean } | "none" | null> {
  const { data, error } = await createAdminClient().rpc("auth_user_status", { p_email: email.trim() });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as { user_id: string; confirmed: boolean } | undefined;
  return row?.user_id ? { id: row.user_id, confirmed: row.confirmed } : "none";
}
