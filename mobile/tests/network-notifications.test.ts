import { describe, expect, it } from 'vitest';
import {
  buildNotifications, notificationText, relativeDay, seenAtFrom, windowStart,
} from '@/features/network/notification-items';
import { strings } from '@/features/network/strings';

const NOW = Date.parse('2026-11-27T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const SEEN = NOW - 24 * 3_600_000;
const labels = (language: 'bg' | 'en') => ({ ...strings[language].notifications });
const empty = { seenAt: SEEN, messages: [] };

describe('seen time', () => {
  it('reads the stored time, or counts the last 3 days as new on the first visit', () => {
    expect(seenAtFrom('2026-11-20T10:00:00.000Z', NOW)).toBe(Date.parse('2026-11-20T10:00:00.000Z'));
    expect(seenAtFrom(null, NOW)).toBe(NOW - 3 * 86_400_000);
    expect(seenAtFrom('garbage', NOW)).toBe(NOW - 3 * 86_400_000);
    expect(windowStart(NOW)).toBe(new Date(NOW - 14 * 86_400_000).toISOString());
  });
});

describe('buildNotifications', () => {
  it('shows no item when there are no messages', () => {
    expect(buildNotifications(empty)).toEqual({ items: [], unread: 0 });
  });

  it('shows no unread message when every message was seen, but still lists them', () => {
    const result = buildNotifications({ ...empty, messages: [{ id: 'm1', created_at: hoursAgo(30) }] });
    expect(result.unread).toBe(0);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].unread).toBe(false);
  });

  it('turns all new messages into one item that opens the messages screen', () => {
    const result = buildNotifications({
      ...empty,
      messages: [
        { id: 'm1', created_at: hoursAgo(2) },
        { id: 'm2', created_at: hoursAgo(1) },
        { id: 'm3', created_at: hoursAgo(40) },
      ],
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: 'messages', kind: 'message', count: 3, target: { app: '/messages' } });
    expect(result.items[0].at).toBe(hoursAgo(1));
    expect(result.unread).toBe(2);
  });

  it('wording follows the language', () => {
    const item = buildNotifications({ ...empty, messages: [{ id: 'm1', created_at: hoursAgo(1) }] }).items[0];
    expect(notificationText(item, labels('bg'))).toBe('Имаш 1 ново съобщение');
    expect(notificationText(item, labels('en'))).toBe('You have 1 new message');
  });
});

describe('messages wording', () => {
  it('uses singular and plural forms', () => {
    expect(strings.bg.notifications.messages(1)).toBe('Имаш 1 ново съобщение');
    expect(strings.bg.notifications.messages(3)).toBe('Имаш 3 нови съобщения');
    expect(strings.en.notifications.messages(1)).toBe('You have 1 new message');
  });
});

describe('relativeDay', () => {
  const en = strings.en.notifications;
  const bg = strings.bg.notifications;
  it('counts calendar days in Sofia', () => {
    expect(relativeDay(hoursAgo(2), NOW, en)).toBe('Today');
    expect(relativeDay(hoursAgo(24), NOW, en)).toBe('Yesterday');
    expect(relativeDay(hoursAgo(72), NOW, en)).toBe('3 days ago');
    expect(relativeDay(hoursAgo(72), NOW, bg)).toBe('Преди 3 дни');
    // 23:30 Sofia time the evening before is "yesterday", even though it is under 24 hours ago
    expect(relativeDay('2026-11-26T21:30:00Z', Date.parse('2026-11-27T06:00:00Z'), bg)).toBe('Вчера');
  });
});
