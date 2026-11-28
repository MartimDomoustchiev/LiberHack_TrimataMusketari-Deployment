import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Profile } from "@/lib/types";

/** When the person last opened the bell, kept in a cookie (no read-state table is needed). */
export const SEEN_COOKIE = "notif_seen";
const WINDOW_DAYS = 14;
const FIRST_VISIT_DAYS = 3;

export type NotificationKind = "application" | "applicant";
export type NotificationItem = { id: string; kind: NotificationKind; text: string; href: string; at: string; unread: boolean };

export async function getSeenAt(now = Date.now()): Promise<number> {
  const raw = (await cookies()).get(SEEN_COOKIE)?.value;
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : now - FIRST_VISIT_DAYS * 86_400_000;
}

type AppUpdate = { id: string; status: string; updated_at: string; listing: { id: string; title: string; company: string } | null };
type NewApplicant = { id: string; created_at: string; listing: { id: string; title: string } | null };

/**
 * What is new for this person: messages they received, updates on their applications (young people and mentors), and new applicants (employers).
 * Everything is read through the person's own session, so the usual access rules apply.
 */
export async function loadNotifications(
  supabase: SupabaseClient,
  userId: string,
  profile: Profile,
  t: Dict,
  seenAt: number,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
  const N = t.notifications;
  const isEmployer = profile.role === "employer";

  const apps = await (isEmployer
      ? supabase
          .from("applications")
          .select("id, created_at, listing:listings!inner(id, title, employer_id)")
          .eq("listing.employer_id", userId)
          .neq("status", "withdrawn")
          .gte("created_at", since)
          .order("created_at", { ascending: false })
          .limit(5)
          .returns<NewApplicant[]>()
      : supabase
          .from("applications")
          .select("id, status, updated_at, listing:listings(id, title, company)")
          .eq("applicant_id", userId)
          .in("status", ["viewed", "interview", "offer", "rejected"])
          .gte("updated_at", since)
          .order("updated_at", { ascending: false })
          .limit(5)
          .returns<AppUpdate[]>()
  );

  const items: NotificationItem[] = [];

  if (isEmployer) {
    for (const a of (apps.data ?? []) as NewApplicant[]) {
      if (!a.listing) continue;
      items.push({ id: `a-${a.id}`, kind: "applicant", text: N.applicant(a.listing.title), href: `/listings/${a.listing.id}`, at: a.created_at, unread: Date.parse(a.created_at) > seenAt });
    }
  } else {
    for (const a of (apps.data ?? []) as AppUpdate[]) {
      if (!a.listing) continue;
      const status = t.jobs.status[a.status as keyof typeof t.jobs.status] ?? a.status;
      items.push({ id: `u-${a.id}`, kind: "application", text: N.application(a.listing.company, a.listing.title, status), href: "/applications", at: a.updated_at, unread: Date.parse(a.updated_at) > seenAt });
    }
  }

  items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const unread = items.filter(item => item.unread).length;
  return { items: items.slice(0, 8), unread };
}
