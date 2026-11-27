import { describe, expect, it } from 'vitest';
import {
  buildNotifications, MAX_ITEMS, notificationText, relativeDay, seenAtFrom, windowStart,
} from '@/features/network/notification-items';
import { strings } from '@/features/network/strings';

const NOW = Date.parse('2026-11-27T12:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const SEEN = NOW - 24 * 3_600_000;
const labels = (language: 'bg' | 'en') => ({
  ...strings[language].notifications, anonymous: strings[language].anonymous, someone: strings[language].someone,
});
const empty = { viewer: 'me', seenAt: SEEN, messages: [], requests: [], people: [], applications: [] };

describe('seen time', () => {
  it('reads the stored time, or counts the last 3 days as new on the first visit', () => {
    expect(seenAtFrom('2026-11-20T10:00:00.000Z', NOW)).toBe(Date.parse('2026-11-20T10:00:00.000Z'));
    expect(seenAtFrom(null, NOW)).toBe(NOW - 3 * 86_400_000);
    expect(seenAtFrom('garbage', NOW)).toBe(NOW - 3 * 86_400_000);
    expect(windowStart(NOW)).toBe(new Date(NOW - 14 * 86_400_000).toISOString());
  });
});

describe('buildNotifications', () => {
  it('folds new messages into one item that counts each message', () => {
    const result = buildNotifications({
      ...empty, messages: [{ created_at: hoursAgo(1) }, { created_at: hoursAgo(2) }, { created_at: hoursAgo(30) }],
    });
    expect(result.items).toHaveLength(1);
    expect(result.items[0])
      .toMatchObject({ kind: 'messages', count: 2, at: hoursAgo(1), target: { app: '/messages' } });
    expect(result.unread).toBe(2);
  });

  it('shows no messages item when every message was seen', () => {
    expect(buildNotifications({ ...empty, messages: [{ created_at: hoursAgo(30) }] }).items).toEqual([]);
  });

  it('lists every pending request, unread only when newer than seen, and opens the requests tab', () => {
    const result = buildNotifications({
      ...empty,
      requests: [
        { id: 'r1', requester_id: 'a', created_at: hoursAgo(3) },
        { id: 'r2', requester_id: 'b', created_at: hoursAgo(48) },
        { id: 'r3', requester_id: 'gone', created_at: hoursAgo(5) },
      ],
      people: [
        { id: 'a', role: 'youth', full_name: 'Ana Petrova' },
        { id: 'b', role: 'experienced', full_name: 'Hidden', is_anonymous: true },
      ],
    });
    expect(result.items.map(i => [i.id, i.unread])).toEqual([['c-r1', true], ['c-r3', true], ['c-r2', false]]);
    expect(result.items[0].target).toEqual({ app: '/network?tab=incoming' });
    expect(result.unread).toBe(2);
    const texts = result.items.map(item => notificationText(item, labels('en')));
    expect(texts).toEqual([
      'Ana Petrova wants to connect with you',
      'Someone wants to connect with you',
      'Anonymous profile wants to connect with you',
    ]);
    expect(notificationText(result.items[0], labels('bg'))).toBe('Ana Petrova иска да се свърже с теб');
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
    const requests = Array.from({ length: 5 }, (_, i) =>
      ({ id: `r${i}`, requester_id: 'x', created_at: hoursAgo(i + 1) }));
    const applications = Array.from({ length: 5 }, (_, i) => ({
      id: `p${i}`, status: 'viewed', updated_at: hoursAgo(i + 1.5), listing: { id: 'l', title: 'T', company: 'C' },
    }));
    const result = buildNotifications({ ...empty, messages: [{ created_at: hoursAgo(0.5) }], requests, applications });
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
