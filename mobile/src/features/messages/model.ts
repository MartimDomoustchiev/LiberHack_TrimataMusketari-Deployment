import type { Language } from '@/lib/i18n';

/** A row of public.messages, as the website selects it (src/lib/types.ts). */
export type Message = {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  listing_id?: string | null;
};

/** The profile columns the website selects for the other person in a conversation. */
export type Partner = {
  id: string;
  full_name: string;
  company_name: string | null;
  role: string;
  is_anonymous: boolean;
  avatar_path?: string | null;
};

/** A message written on this phone that the server has not confirmed yet. */
export type PendingMessage = Message & { pending: true };

export type ThreadMessage = Message | PendingMessage;

export const bodyLimit = 2000;
export const reportLimit = 500;
export const reportMinimum = 3;
export const pollInterval = 15_000;

/**
 * The website's inbox: the newest message of each conversation,
 * from a 200-message window ordered newest first.
 */
export function latestByPartner(messages: Message[], userId: string) {
  const latest = new Map<string, Message>();
  for (const message of messages) {
    const id = message.sender_id === userId ? message.recipient_id : message.sender_id;
    if (!latest.has(id)) latest.set(id, message);
  }
  return latest;
}

/** Most recent message with a listing, even if later replies omitted the ID. */
export function latestListingsByPartner(messages: Message[], userId: string) {
  const latest = new Map<string, string>();
  for (const message of messages) {
    const partner = message.sender_id === userId ? message.recipient_id : message.sender_id;
    if (message.listing_id && !latest.has(partner)) latest.set(partner, message.listing_id);
  }
  return latest;
}

/** The website shows the dot ("latest message is from them") when the newest message was not sent by you. */
export function isUnread(latest: Message, userId: string) {
  return latest.sender_id !== userId;
}

export function unreadCount(latest: Map<string, Message>, userId: string) {
  let count = 0;
  for (const message of latest.values()) {
    if (isUnread(message, userId)) count += 1;
  }
  return count;
}

/**
 * The website's identity rules (src/lib/anonymous.ts and the messages pages): an anonymous young person
 * or mentor shows as "Anonymous profile" without a photo; a person with a company (company_name, set in Settings) always
 * shows their name and company.
 */
/** A person who added a company: there are no separate employer accounts any more. */
export function hasCompany(partner: Pick<Partner, 'company_name'>) {
  return !!partner.company_name?.trim();
}

/**
 * Whether the box to write shows. The database decides in the end: a first message must be about a live listing of
 * the person it goes to, and a conversation that already exists can go on from both sides.
 */
export function canCompose(userId: string, partnerId: string, messageCount: number, listingId?: string) {
  return userId !== partnerId && (messageCount > 0 || !!listingId);
}

export function partnerIdentity(
  partner: Partner | undefined,
  viewerId: string,
  labels: { anonymous: string; someone: string },
) {
  if (!partner) return { name: labels.someone, company: null, title: labels.someone, photo: null };
  const employer = partner.role === 'employer' || hasCompany(partner);
  const hidden = partner.is_anonymous && partner.id !== viewerId && !employer;
  if (hidden) return { name: labels.anonymous, company: null, title: labels.anonymous, photo: null };
  const company = hasCompany(partner) ? partner.company_name!.trim() : null;
  return {
    name: partner.full_name,
    company,
    title: company ? `${partner.full_name} · ${company}` : partner.full_name,
    photo: partner.avatar_path || null,
  };
}

export function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  return words.map(word => word[0]?.toUpperCase()).join('') || '?';
}

const timeZone = 'Europe/Sofia';
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});

function formatters(locale: string) {
  return {
    time: new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit' }),
    day: new Intl.DateTimeFormat(locale, { timeZone, day: 'numeric', month: 'long' }),
    dayWithYear: new Intl.DateTimeFormat(locale, {
      timeZone, day: 'numeric', month: 'long', year: 'numeric',
    }),
  };
}

const formats = { bg: formatters('bg-BG'), en: formatters('en-GB') };
const relativeDays = {
  bg: { today: 'Днес', yesterday: 'Вчера' },
  en: { today: 'Today', yesterday: 'Yesterday' },
};

/** The calendar day in Sofia (everyone on OneForAll is in Bulgaria), as YYYY-MM-DD. */
export function sofiaDay(value: Date) {
  return dayKeyFormat.format(value);
}

function previousDay(key: string) {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

export function messageTime(iso: string, language: Language) {
  return formats[language].time.format(new Date(iso));
}

/** "Today", "Yesterday", "27 November", or "27 November 2025" for another year. */
export function dayLabel(iso: string, language: Language, now = new Date()) {
  const date = new Date(iso);
  const key = sofiaDay(date);
  const today = sofiaDay(now);
  if (key === today) return relativeDays[language].today;
  if (key === previousDay(today)) return relativeDays[language].yesterday;
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return (sameYear ? formats[language].day : formats[language].dayWithYear).format(date);
}

/** The inbox shows the time for today's messages and the day for older ones. */
export function inboxTime(iso: string, language: Language, now = new Date()) {
  if (sofiaDay(new Date(iso)) === sofiaDay(now)) return messageTime(iso, language);
  return dayLabel(iso, language, now);
}

export type ThreadRow = { message: ThreadMessage; time: string; separator: string | null };

/**
 * Rows for an inverted list (newest first). A row carries the day label when it is the first
 * message of its Sofia day, so the separator is drawn above that message.
 */
export function threadRows(messages: ThreadMessage[], language: Language, now = new Date()): ThreadRow[] {
  let previous = '';
  const rows = messages.map(message => {
    const key = sofiaDay(new Date(message.created_at));
    const separator = key !== previous ? dayLabel(message.created_at, language, now) : null;
    previous = key;
    return { message, time: messageTime(message.created_at, language), separator };
  });
  return rows.reverse();
}

export function isPending(message: ThreadMessage): message is PendingMessage {
  return 'pending' in message && message.pending;
}

export function pendingMessage(
  userId: string,
  recipientId: string,
  body: string,
  now = new Date(),
): PendingMessage {
  return {
    id: `pending-${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
    sender_id: userId,
    recipient_id: recipientId,
    body,
    created_at: now.toISOString(),
    pending: true,
  };
}

/** The server's messages followed by the ones still on their way, oldest first. */
export function withPending(messages: Message[], pending: PendingMessage[]): ThreadMessage[] {
  return pending.length ? [...messages, ...pending] : messages;
}

/** The fields of the website's reply form (sendMessage): hidden recipient_id and the body textarea. */
const UUID = /^[0-9a-f-]{36}$/i;

/** The website's form fields; `listing_id` says which listing the conversation is about (messages are only about jobs). */
export function messageFields(recipientId: string, body: string, listingId?: string) {
  const fields: Record<string, string> = { recipient_id: recipientId, body: body.trim().slice(0, bodyLimit) };
  if (listingId && UUID.test(listingId)) fields.listing_id = listingId;
  return fields as { recipient_id: string; body: string; listing_id?: string };
}

export function canSend(body: string) {
  return body.trim().length > 0;
}

export const reportReasons = ['abuse', 'spam', 'identity', 'other'] as const;
export type ReportReason = (typeof reportReasons)[number];

/**
 * The website's report form has one "What is wrong?" textarea (reason, 3–500 characters).
 * The app asks for a reason first and an optional note, and sends both in that one field.
 */
export function reportFields(reportedId: string, reason: string, note: string) {
  const text = [reason.trim(), note.trim()].filter(Boolean).join('\n');
  return { reported_id: reportedId, target: 'message', reason: text.slice(0, reportLimit) };
}

/** A reason must be picked; "other" needs a short note, since the label alone says nothing. */
export function canReport(reason: ReportReason | null, note: string) {
  if (!reason) return false;
  return reason !== 'other' || note.trim().length >= reportMinimum;
}
