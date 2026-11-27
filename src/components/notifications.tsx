import { getOptionalUser } from "@/lib/session";
import { getT } from "@/lib/i18n/server";
import { getSeenAt, loadNotifications } from "@/lib/notifications";
import { NotificationBell } from "@/components/notification-bell";

/** The bell with live data. Loaded inside <Suspense>, so the page never waits for it. */
export async function Notifications() {
  const [{ supabase, user, profile }, { t }] = await Promise.all([getOptionalUser(), getT()]);
  if (!user || !profile?.onboarded) return null;
  const { items, unread } = await loadNotifications(supabase, user.id, profile, t, await getSeenAt());
  return <NotificationBell items={items} unread={unread} labels={{ title: t.notifications.title, none: t.notifications.none, aria: t.notifications.aria(unread) }} />;
}
