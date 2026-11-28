// Pure notification logic, mirroring loadNotifications in the website's src/lib/notifications.ts.
// No React Native imports, so it is unit tested in mobile/tests/network-notifications.test.ts.
export const WINDOW_DAYS = 14;
export const FIRST_VISIT_DAYS = 3;
export const MAX_ITEMS = 8;
const DAY = 86_400_000;

export type MessageRow = { sender_id: string; created_at: string };
export type ApplicationRow = {
  id: string;
  status: string;
  updated_at: string;
  listing: { id: string; title: string; company: string } | null;
};

/** Where an item leads: a screen in the app, or a page on the website when the app has none. */
export type Target = { app: string } | { web: string };

export type NotificationItem =
  | { id: string; kind: 'messages'; count: number; at: string; unread: boolean; target: Target }
  | {
    id: string; kind: 'application'; company: string; title: string; status: string;
    at: string; unread: boolean; target: Target;
  };

export const windowStart = (now: number) => new Date(now - WINDOW_DAYS * DAY).toISOString();

/** The stored "seen" time, or 3 days ago on the first visit (website: getSeenAt). */
export function seenAtFrom(raw: string | null, now: number) {
  const time = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(time) ? time : now - FIRST_VISIT_DAYS * DAY;
}

export function buildNotifications(input: {
  seenAt: number;
  messages: MessageRow[];
  applications: ApplicationRow[];
}) {
  const { seenAt } = input;
  const items: NotificationItem[] = [];

  const newMessages = input.messages.filter(row => Date.parse(row.created_at) > seenAt);
  const threads = new Map<string, { count: number; at: string }>();
  for (const message of newMessages) {
    const thread = threads.get(message.sender_id);
    if (thread) thread.count++;
    else threads.set(message.sender_id, { count: 1, at: message.created_at });
  }
  for (const [sender, thread] of threads) {
    items.push({
      id: `messages-${sender}`, kind: 'messages', count: thread.count, at: thread.at,
      unread: true, target: { app: `/messages/${sender}` },
    });
  }

  for (const row of input.applications) {
    if (!row.listing) continue;
    items.push({
      id: `u-${row.id}`, kind: 'application', company: row.listing.company, title: row.listing.title,
      status: row.status, at: row.updated_at, unread: Date.parse(row.updated_at) > seenAt,
      target: { web: '/applications' },
    });
  }

  items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const unread = newMessages.length + items.filter(item => item.kind !== 'messages' && item.unread).length;
  return { items: items.slice(0, MAX_ITEMS), unread };
}

type TextLabels = {
  messages: (n: number) => string;
  application: (company: string, title: string, status: string) => string;
  status: Record<string, string>;
};

/** The item's sentence in the current language (website: t.notifications.*). */
export function notificationText(item: NotificationItem, labels: TextLabels) {
  if (item.kind === 'messages') return labels.messages(item.count);
  return labels.application(item.company, item.title, labels.status[item.status] ?? item.status);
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
