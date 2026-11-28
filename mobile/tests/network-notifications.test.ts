import { describe, expect, it } from 'vitest';
import {
  buildNotifications, MAX_ITEMS, notificationText, relativeDay, seenAtFrom, windowStart,
} from '@/features/network/notification-items';
import { strings } from '@/features/network/strings';

const NOW = Date.parse('2026-11-27T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const SEEN = NOW - 24 * 3_600_000;
const labels = (language: 'bg' | 'en') => ({ ...strings[language].notifications });
const empty = { seenAt: SEEN, messages: [], applications: [] };

describe('seen time', () => {
  it('reads the stored time, or counts the last 3 days as new on the first visit', () => {
    expect(seenAtFrom('2026-11-20T10:00:00.000Z', NOW)).toBe(Date.parse('2026-11-20T10:00:00.000Z'));
    expect(seenAtFrom(null, NOW)).toBe(NOW - 3 * 86_400_000);
    expect(seenAtFrom('garbage', NOW)).toBe(NOW - 3 * 86_400_000);
    expect(windowStart(NOW)).toBe(new Date(NOW - 14 * 86_400_000).toISOString());
  });
});

describe('buildNotifications', () => {
  it('groups new messages by sender and links to each thread', () => {
    const result = buildNotifications({
      ...empty, messages: [
        { sender_id: 'first', created_at: hoursAgo(1) },
        { sender_id: 'second', created_at: hoursAgo(1.5) },
        { sender_id: 'first', created_at: hoursAgo(2) },
        { sender_id: 'first', created_at: hoursAgo(30) },
      ],
    });
    expect(result.items).toMatchObject([
      { kind: 'messages', count: 2, at: hoursAgo(1), target: { app: '/messages/first' } },
      { kind: 'messages', count: 1, at: hoursAgo(1.5), target: { app: '/messages/second' } },
    ]);
    expect(result.unread).toBe(3);
  });

  it('shows no messages item when every message was seen', () => {
    expect(buildNotifications({ ...empty, messages: [{ sender_id: 'first', created_at: hoursAgo(30) }] }).items).toEqual([]);
  });

  it('turns application updates into website links with the translated status', () => {
    const result = buildNotifications({
      ...empty,
      applications: [
        {
          id: 'p1', status: 'interview', updated_at: hoursAgo(2),
          listing: { id: 'l', title: 'Intern', company: 'Acme' },
        },
        { id: 'p2', status: 'offer', updated_at: hoursAgo(1), listing: null },
      ],
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].target).toEqual({ web: '/applications' });
    expect(notificationText(result.items[0], labels('bg'))).toBe('Acme: Intern, сега „Интервю“');
    expect(notificationText(result.items[0], labels('en'))).toBe('Acme: Intern, now “Interview”');
  });

  it('sorts newest first and keeps at most 8 items, but counts all unread', () => {
    const applications = Array.from({ length: 10 }, (_, i) => ({
      id: `p${i}`, status: 'viewed', updated_at: hoursAgo(i + 1.5), listing: { id: 'l', title: 'T', company: 'C' },
    }));
    const result = buildNotifications({ ...empty, messages: [{ sender_id: 'first', created_at: hoursAgo(0.5) }], applications });
    expect(result.items).toHaveLength(MAX_ITEMS);
    expect(result.items[0].kind).toBe('messages');
    const times = result.items.map(item => Date.parse(item.at));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect(result.unread).toBe(11);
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
