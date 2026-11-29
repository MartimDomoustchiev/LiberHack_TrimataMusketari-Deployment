// Pure notification logic, mirroring loadNotifications in the website's src/lib/notifications.ts.
// No React Native imports, so it is unit tested in mobile/tests/network-notifications.test.ts.
export const WINDOW_DAYS = 14;
export const FIRST_VISIT_DAYS = 3;
const DAY = 86_400_000;

export type MessageRow = { id: string; created_at: string };

/** Where an item leads: a screen in the app, or a page on the website when the app has none. */
export type Target = { app: string } | { web: string };

/** One line for all new messages of the last two weeks (website: one "messages" item). */
export type NotificationItem = {
  id: 'messages'; kind: 'message'; count: number; at: string; unread: boolean; target: Target;
};

export const windowStart = (now: number) => new Date(now - WINDOW_DAYS * DAY).toISOString();

/** The stored "seen" time, or 3 days ago on the first visit (website: getSeenAt). */
export function seenAtFrom(raw: string | null, now: number) {
  const time = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(time) ? time : now - FIRST_VISIT_DAYS * DAY;
}

/** The messages received in the window, as one item; `unread` counts the ones after the seen time. */
export function buildNotifications(input: { seenAt: number; messages: MessageRow[] }) {
  const rows = [...input.messages].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  if (rows.length === 0) return { items: [] as NotificationItem[], unread: 0 };

  const fresh = rows.filter(row => Date.parse(row.created_at) > input.seenAt).length;
  const items: NotificationItem[] = [{
    id: 'messages', kind: 'message', count: rows.length, at: rows[0].created_at,
    unread: fresh > 0, target: { app: '/messages' },
  }];
  return { items, unread: fresh };
}

type TextLabels = { messages: (n: number) => string };

/** The item's sentence in the current language (website: t.notifications.messages). */
export function notificationText(item: NotificationItem, labels: TextLabels) {
  return labels.messages(item.count);
}

export type TimeLabels = { today: string; yesterday: string; daysAgo: (n: number) => string };

/** "Today", "Yesterday" or "3 days ago", counted in calendar days in Sofia. */
export function relativeDay(iso: string, now: number, labels: TimeLabels) {
  const day = (time: number) => {
    const text = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Sofia', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date(time));
    return Date.parse(`${text}T00:00:00Z`) / DAY;
  };
  const days = Math.max(0, Math.round(day(now) - day(Date.parse(iso))));
  if (days === 0) return labels.today;
  if (days === 1) return labels.yesterday;
  return labels.daysAgo(days);
}
