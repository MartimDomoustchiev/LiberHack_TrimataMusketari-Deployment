import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dict } from "@/lib/i18n/dictionaries";
import { shownName } from "@/lib/anonymous";
import { canNetwork, type Profile } from "@/lib/types";

/** When the person last opened the bell, kept in a cookie (no read-state table is needed). */
export const SEEN_COOKIE = "notif_seen";
const WINDOW_DAYS = 14;
const FIRST_VISIT_DAYS = 3;

export type NotificationKind = "messages" | "connection" | "application" | "applicant";
export type NotificationItem = { id: string; kind: NotificationKind; text: string; href: string; at: string; unread: boolean };

export async function getSeenAt(now = Date.now()): Promise<number> {
  const raw = (await cookies()).get(SEEN_COOKIE)?.value;
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : now - FIRST_VISIT_DAYS * 86_400_000;
}

type AppUpdate = { id: string; status: string; updated_at: string; listing: { id: string; title: string; company: string } | null };
type NewApplicant = { id: string; created_at: string; listing: { id: string; title: string } | null };

/**
 * What is new for this person: messages they received, connection requests waiting for an answer,
 * updates on their applications (young people and mentors), and new applicants (employers).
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

  const [msgs, requests, apps] = await Promise.all([
    supabase.from("messages").select("created_at").eq("recipient_id", userId).gte("created_at", since).order("created_at", { ascending: false }).limit(50),
    canNetwork(profile)
      ? supabase.from("connections").select("id, requester_id, created_at").eq("addressee_id", userId).eq("status", "pending").order("created_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: [] as { id: string; requester_id: string; created_at: string }[] }),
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
  if (newMessages.length > 0) {
    items.push({ id: "messages", kind: "messages", text: N.messages(newMessages.length), href: "/messages", at: newMessages[0].created_at as string, unread: true });
  }

  const reqRows = requests.data ?? [];
  if (reqRows.length > 0) {
    const { data: people } = await supabase.from("profiles").select("id, role, full_name, is_anonymous").in("id", reqRows.map((r) => r.requester_id));
    const byId = new Map((people ?? []).map((p) => [p.id as string, p]));
    for (const r of reqRows) {
      const p = byId.get(r.requester_id);
      const name = p ? shownName(p as { id: string; role: string; full_name: string; is_anonymous?: boolean }, userId, t.common.anonymousProfile) : t.messages.someone;
      items.push({ id: `c-${r.id}`, kind: "connection", text: N.connection(name), href: "/network", at: r.created_at, unread: Date.parse(r.created_at) > seenAt });
    }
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
  // the messages item stands for several messages, so it counts for all of them
  const unread = items.reduce((sum, i) => sum + (i.unread ? (i.kind === "messages" ? newMessages.length : 1) : 0), 0);
  return { items: items.slice(0, 8), unread };
}
