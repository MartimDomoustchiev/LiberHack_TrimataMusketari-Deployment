"use server";

import { cookies } from "next/headers";
import { SEEN_COOKIE } from "@/lib/notifications";

/** The bell was opened: everything up to now counts as seen (on this browser). */
export async function markNotificationsSeen() {
  (await cookies()).set(SEEN_COOKIE, new Date().toISOString(), { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
}
