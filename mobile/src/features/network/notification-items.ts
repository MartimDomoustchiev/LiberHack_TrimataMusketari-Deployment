// Pure notification logic, mirroring loadNotifications in the website's src/lib/notifications.ts.
// No React Native imports, so it is unit tested in mobile/tests/network-notifications.test.ts.
import { isAnonymous, type Identity } from './model';

export const WINDOW_DAYS = 14;
export const FIRST_VISIT_DAYS = 3;
export const MAX_ITEMS = 8;
const DAY = 86_400_000;

export type MessageRow = { created_at: string };
export type RequestRow = { id: string; requester_id: string; created_at: string };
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
    id: string; kind: 'connection'; name: string | null; anonymous: boolean;
    at: string; unread: boolean; target: Target;
  }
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
  viewer: string;
  seenAt: number;
  messages: MessageRow[];
  requests: RequestRow[];
  people: Identity[];
  applications: ApplicationRow[];
}) {
  const { viewer, seenAt } = input;
  const items: NotificationItem[] = [];

  const newMessages = input.messages.filter(row => Date.parse(row.created_at) > seenAt);
  if (newMessages.length > 0) {
    // the website only reads created_at here, so the item opens the inbox rather than one conversation
    items.push({
      id: 'messages', kind: 'messages', count: newMessages.length, at: newMessages[0].created_at,
      unread: true, target: { app: '/messages' },
    });
  }

  const byId = new Map(input.people.map(person => [person.id, person]));
  for (const row of input.requests) {
    const person = byId.get(row.requester_id);
    // an anonymous or unknown person gets a translated label when the text is built
    const anonymous = person ? isAnonymous(person, viewer) : false;
    const name = person && !anonymous ? person.full_name : null;
    items.push({
      id: `c-${row.id}`, kind: 'connection', name, anonymous, at: row.created_at,
      unread: Date.parse(row.created_at) > seenAt, target: { app: '/network?tab=incoming' },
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
  // the messages item stands for several messages, so it counts for all of them
  const unread = items.reduce((sum, item) => {
    if (!item.unread) return sum;
    return sum + (item.kind === 'messages' ? item.count : 1);
  }, 0);
  return { items: items.slice(0, MAX_ITEMS), unread };
}

type TextLabels = {
  anonymous: string;
  someone: string;
  messages: (n: number) => string;
  connection: (name: string) => string;
  application: (company: string, title: string, status: string) => string;
  status: Record<string, string>;
};

/** The item's sentence in the current language (website: t.notifications.*). */
export function notificationText(item: NotificationItem, labels: TextLabels) {
  if (item.kind === 'messages') return labels.messages(item.count);
  if (item.kind === 'connection') {
    const name = item.anonymous ? labels.anonymous : item.name ?? labels.someone;
    return labels.connection(name);
  }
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
