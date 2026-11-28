import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Profile } from "@/lib/types";

/** When the person last opened the bell, kept in a cookie (no read-state table is needed). */
export const SEEN_COOKIE = "notif_seen";
const WINDOW_DAYS = 14;
const FIRST_VISIT_DAYS = 3;

export type NotificationKind = "messages" | "application" | "applicant";
export type NotificationItem = { id: string; kind: NotificationKind; text: string; href: string; at: string; unread: boolean };

export async function getSeenAt(now = Date.now()): Promise<number> {
  const raw = (await cookies()).get(SEEN_COOKIE)?.value;
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : now - FIRST_VISIT_DAYS * 86_400_000;
}

export async function countUnreadMessages(supabase: SupabaseClient, userId: string, senderId?: string): Promise<number> {
  const seenAt = new Date(await getSeenAt()).toISOString();
  const query = supabase.from("messages").select("id", { count: "exact", head: true })
    .eq("recipient_id", userId).gt("created_at", seenAt);
  if (senderId) query.eq("sender_id", senderId);
  return (await query).count ?? 0;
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

  const [msgs, apps] = await Promise.all([
    supabase.from("messages").select("sender_id, created_at").eq("recipient_id", userId).gte("created_at", since).order("created_at", { ascending: false }).limit(50),
    isEmployer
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
          .returns<AppUpdate[]>(),
  ]);

  const items: NotificationItem[] = [];

  const newMessages = (msgs.data ?? []).filter((m) => Date.parse(m.created_at as string) > seenAt);
  const threads = new Map<string, { count: number; at: string }>();
  for (const message of newMessages) {
    const thread = threads.get(message.sender_id);
    if (thread) thread.count++;
    else threads.set(message.sender_id, { count: 1, at: message.created_at });
  }
  for (const [sender, thread] of threads) {
    items.push({ id: `messages-${sender}`, kind: "messages", text: N.messages(thread.count), href: `/messages/${sender}`, at: thread.at, unread: true });
  }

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
  const unread = newMessages.length + items.filter((item) => item.kind !== "messages" && item.unread).length;
  return { items: items.slice(0, 8), unread };
}
