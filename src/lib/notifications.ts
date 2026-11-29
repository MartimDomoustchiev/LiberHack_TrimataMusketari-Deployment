import "server-only";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Dict } from "@/lib/i18n/dictionaries";
import type { Profile } from "@/lib/types";

/** When the person last opened the bell, kept in a cookie (no read-state table is needed). */
export const SEEN_COOKIE = "notif_seen";
const WINDOW_DAYS = 14;
const FIRST_VISIT_DAYS = 3;

export type NotificationKind = "message";
export type NotificationItem = { id: string; kind: NotificationKind; text: string; href: string; at: string; unread: boolean };

export async function getSeenAt(now = Date.now()): Promise<number> {
  const raw = (await cookies()).get(SEEN_COOKIE)?.value;
  const t = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(t) ? t : now - FIRST_VISIT_DAYS * 86_400_000;
}

type NewMessage = { id: string; created_at: string };

/**
 * What is new for this person: the messages they received in the last two weeks, one line for all of them. Read through
 * the person's own session, so the usual access rules apply. `unread` counts the ones since the bell was last opened.
 */
export async function loadNotifications(
  supabase: SupabaseClient,
  userId: string,
  _profile: Profile,
  t: Dict,
  seenAt: number,
): Promise<{ items: NotificationItem[]; unread: number }> {
  const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000).toISOString();
  const { data } = await supabase
    .from("messages")
    .select("id, created_at")
    .eq("recipient_id", userId)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<NewMessage[]>();
  const rows = data ?? [];
  if (rows.length === 0) return { items: [], unread: 0 };

  const fresh = rows.filter((m) => Date.parse(m.created_at) > seenAt).length;
  const items: NotificationItem[] = [{
    id: "messages",
    kind: "message",
    text: t.notifications.messages(rows.length),
    href: "/messages",
    at: rows[0].created_at,
    unread: fresh > 0,
  }];
  return { items, unread: fresh };
}
