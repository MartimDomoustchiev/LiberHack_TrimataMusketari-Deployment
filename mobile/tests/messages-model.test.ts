import { describe, expect, it } from 'vitest';
import {
  canCompose, canReport, canSend, dayLabel, hasCompany, inboxTime, initials, isPending, isUnread, latestByPartner, latestListingsByPartner, messageFields,
  partnerIdentity, pendingMessage, reportFields, sofiaDay, threadRows, unreadCount, withPending,
  type Message, type Partner,
} from '../src/features/messages/model';

const me = '11111111-1111-1111-1111-111111111111';
const ana = '22222222-2222-2222-2222-222222222222';
const firm = '33333333-3333-3333-3333-333333333333';
const labels = { anonymous: 'Anonymous profile', someone: 'Someone' };

function message(id: string, from: string, to: string, at: string, body = id): Message {
  return { id, sender_id: from, recipient_id: to, body, created_at: at };
}

describe('inbox', () => {
  // newest first, as the website's query orders them
  const window = [
    message('m4', firm, me, '2026-11-27T09:00:00Z'),
    message('m3', me, ana, '2026-11-26T09:00:00Z'),
    message('m2', ana, me, '2026-11-25T09:00:00Z'),
    message('m1', me, firm, '2026-11-24T09:00:00Z'),
  ];

  it('keeps the newest message of each conversation', () => {
    const latest = latestByPartner(window, me);
    expect([...latest.keys()]).toEqual([firm, ana]);
    expect(latest.get(firm)?.id).toBe('m4');
    expect(latest.get(ana)?.id).toBe('m3');
  });

  it('keeps the newest named listing when an old app replies without an ID', () => {
    const messages = [
      { ...window[0], listing_id: null },
      window[1],
      { ...window[2], listing_id: 'second-listing' },
      { ...window[3], listing_id: 'first-listing' },
    ];
    expect(latestListingsByPartner(messages, me)).toEqual(new Map([
      [ana, 'second-listing'],
      [firm, 'first-listing'],
    ]));
  });

  it('marks a conversation when the newest message is from the other person', () => {
    const latest = latestByPartner(window, me);
    expect(isUnread(latest.get(firm)!, me)).toBe(true);
    expect(isUnread(latest.get(ana)!, me)).toBe(false);
    expect(unreadCount(latest, me)).toBe(1);
    expect(unreadCount(new Map(), me)).toBe(0);
  });
});

describe('partnerIdentity', () => {
  const youth: Partner = {
    id: ana, full_name: 'Ана Петрова', company_name: null, role: 'youth', is_anonymous: false,
  };

  it('shows a young person by name and photo', () => {
    const shown = partnerIdentity({ ...youth, avatar_path: 'a/b.png' }, me, labels);
    expect(shown).toEqual({
      name: 'Ана Петрова', company: null, title: 'Ана Петрова', photo: 'a/b.png',
    });
  });

  it('hides an anonymous young person, but never from themselves', () => {
    const hidden = partnerIdentity({ ...youth, is_anonymous: true, avatar_path: 'a/b.png' }, me, labels);
    expect(hidden).toMatchObject({ name: 'Anonymous profile', title: 'Anonymous profile', photo: null });
    expect(partnerIdentity({ ...youth, is_anonymous: true }, ana, labels).name).toBe('Ана Петрова');
  });

  it('shows employers with their company, even when the flag is set', () => {
    const employer: Partner = {
      id: firm, full_name: 'Иван Иванов', company_name: 'Pixel', role: 'employer', is_anonymous: true,
    };
    expect(partnerIdentity(employer, me, labels)).toMatchObject({
      name: 'Иван Иванов', company: 'Pixel', title: 'Иван Иванов · Pixel',
    });
    const noCompany = partnerIdentity({ ...employer, company_name: null }, me, labels);
    expect(noCompany).toMatchObject({ company: null, title: 'Иван Иванов' });
  });

  it('shows a person with a company (any role) with the company, and never hides them', () => {
    const owner: Partner = { id: firm, full_name: 'Иван Иванов', company_name: ' Pixel ', role: 'youth', is_anonymous: true };
    expect(hasCompany(owner)).toBe(true);
    expect(partnerIdentity(owner, me, labels)).toMatchObject({ name: 'Иван Иванов', company: 'Pixel', title: 'Иван Иванов · Pixel' });
    expect(hasCompany({ company_name: '   ' })).toBe(false);
    expect(hasCompany({ company_name: null })).toBe(false);
  });

  it('falls back to "Someone" without a profile', () => {
    expect(partnerIdentity(undefined, me, labels)).toMatchObject({ name: 'Someone', photo: null });
  });

  it('builds initials', () => {
    expect(initials('Ана Мария Петрова')).toBe('АМ');
    expect(initials('  pixel ')).toBe('P');
    expect(initials('')).toBe('?');
  });
});

describe('dates in Sofia time', () => {
  const now = new Date('2026-11-27T10:00:00Z');

  it('uses the Sofia calendar day in winter and summer', () => {
    // 22:30 UTC is already the next day in Sofia (UTC+2 in winter, UTC+3 in summer)
    expect(sofiaDay(new Date('2026-11-26T22:30:00Z'))).toBe('2026-11-27');
    expect(sofiaDay(new Date('2026-11-26T21:30:00Z'))).toBe('2026-11-26');
    expect(sofiaDay(new Date('2026-07-14T21:30:00Z'))).toBe('2026-07-15');
    expect(sofiaDay(new Date('2026-07-14T20:30:00Z'))).toBe('2026-07-14');
  });

  it('labels today, yesterday and older days in both languages', () => {
    expect(dayLabel('2026-11-27T06:00:00Z', 'bg', now)).toBe('Днес');
    expect(dayLabel('2026-11-26T06:00:00Z', 'en', now)).toBe('Yesterday');
    expect(dayLabel('2026-11-20T06:00:00Z', 'bg', now)).toBe('20 ноември');
    expect(dayLabel('2026-11-20T06:00:00Z', 'en', now)).toBe('20 November');
    expect(dayLabel('2025-11-20T06:00:00Z', 'en', now)).toBe('20 November 2025');
  });

  it('crosses into yesterday at Sofia midnight, not UTC midnight', () => {
    const earlyMorning = new Date('2026-11-26T22:10:00Z'); // 00:10 on 27 Nov in Sofia
    expect(dayLabel('2026-11-26T21:50:00Z', 'en', earlyMorning)).toBe('Yesterday');
    expect(dayLabel('2026-11-26T22:05:00Z', 'en', earlyMorning)).toBe('Today');
  });

  it('shows the time for today in the inbox and the day otherwise', () => {
    expect(inboxTime('2026-11-27T08:05:00Z', 'bg', now)).toBe('10:05');
    expect(inboxTime('2026-11-26T08:05:00Z', 'bg', now)).toBe('Вчера');
  });
});

describe('threadRows', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  const thread = [
    message('a', ana, me, '2026-11-26T08:00:00Z'),
    message('b', me, ana, '2026-11-26T09:00:00Z'),
    message('c', ana, me, '2026-11-26T22:30:00Z'), // 00:30 on 27 Nov in Sofia
    message('d', me, ana, '2026-11-27T08:00:00Z'),
  ];

  it('returns newest first with a separator above the first message of each day', () => {
    const rows = threadRows(thread, 'en', now);
    expect(rows.map(row => row.message.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(rows.map(row => row.separator)).toEqual([null, 'Today', null, 'Yesterday']);
    expect(rows[1].time).toBe('00:30');
  });

  it('returns nothing for an empty thread', () => {
    expect(threadRows([], 'bg', now)).toEqual([]);
  });
});

describe('sending', () => {
  it('sends the website form fields, trimmed and capped at 2000 characters', () => {
    expect(messageFields(ana, '  Здравей!  ')).toEqual({ recipient_id: ana, body: 'Здравей!' });
    expect(messageFields(ana, 'x'.repeat(2500)).body).toHaveLength(2000);
    // a conversation started from a listing says which one; anything that isn't an id is left out
    const listing = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(messageFields(ana, 'Hi', listing)).toEqual({ recipient_id: ana, body: 'Hi', listing_id: listing });
    expect(messageFields(ana, 'Hi', 'nope')).toEqual({ recipient_id: ana, body: 'Hi' });
  });

  it('does not send blank messages', () => {
    expect(canSend('   \n ')).toBe(false);
    expect(canSend(' a ')).toBe(true);
  });

  it('appends a pending message after the server ones and removes it again', () => {
    const server = [message('a', ana, me, '2026-11-26T08:00:00Z')];
    const temp = pendingMessage(me, ana, 'Здрасти', new Date('2026-11-27T10:00:00Z'));
    expect(isPending(temp)).toBe(true);
    expect(isPending(server[0])).toBe(false);
    expect(temp).toMatchObject({ sender_id: me, recipient_id: ana, body: 'Здрасти' });
    expect(withPending(server, [temp]).map(m => m.id)).toEqual(['a', temp.id]);
    expect(withPending(server, [])).toBe(server);
    const other = pendingMessage(me, ana, 'Здрасти', new Date('2026-11-27T10:00:00Z'));
    expect(other.id).not.toBe(temp.id);
  });
});

describe('reporting', () => {
  it('sends the website fields with target "message"', () => {
    expect(reportFields(ana, 'Spam or a scam', '  links to a fake site ')).toEqual({
      reported_id: ana, target: 'message', reason: 'Spam or a scam\nlinks to a fake site',
    });
    expect(reportFields(ana, 'Fake profile', '   ').reason).toBe('Fake profile');
  });

  it('keeps the reason within the website limits', () => {
    const fields = reportFields(ana, 'Друго', 'x'.repeat(800));
    expect(fields.reason.length).toBe(500);
    expect(reportFields(ana, 'Фалшив профил', '').reason.length).toBeGreaterThanOrEqual(3);
  });

  it('needs a reason, and a short note for "other"', () => {
    expect(canReport(null, 'something')).toBe(false);
    expect(canReport('spam', '')).toBe(true);
    expect(canReport('other', ' a ')).toBe(false);
    expect(canReport('other', 'abc')).toBe(true);
  });
});

describe('canCompose', () => {
  const listing = '44444444-4444-4444-4444-444444444444';

  it('lets either side answer a conversation that already exists', () => {
    expect(canCompose(me, firm, 2)).toBe(true);
    expect(canCompose(me, ana, 1)).toBe(true);
  });

  it('lets a first message through only when it is about a listing', () => {
    expect(canCompose(me, firm, 0, listing)).toBe(true);
    expect(canCompose(me, firm, 0)).toBe(false);
  });

  it('never lets you write to yourself', () => {
    expect(canCompose(me, me, 3, listing)).toBe(false);
  });
});
