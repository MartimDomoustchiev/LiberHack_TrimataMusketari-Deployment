import { describe, expect, it } from 'vitest';
import {
  avatarUrl, discover, displayName, formatDay, groupConnections, initials, isFresh, listingMeta, match, matchTags,
  networkable, relationship, relationshipWith, removeFields, reportFields, requestFields, responseFields,
  type Connection, type Person,
} from '@/features/network/model';
import { strings } from '@/features/network/strings';

const ME = 'me';
const person = (id: string, extra: Partial<Person> = {}): Person => ({
  id, role: 'youth', full_name: `Name ${id}`, headline: '', bio: '', company_name: '', city: '', skills: [],
  open_to: [], is_discoverable: true, dream: null, ...extra,
});
const row = (id: string, requester: string, addressee: string, status: Connection['status'], note = ''): Connection =>
  ({ id, requester_id: requester, addressee_id: addressee, status, note });

describe('connections', () => {
  const rows = [
    row('1', ME, 'a', 'accepted'),
    row('2', 'b', ME, 'accepted'),
    row('3', 'c', ME, 'pending', 'hi'),
    row('4', ME, 'd', 'pending'),
    row('5', ME, 'e', 'declined'),
    row('6', 'f', ME, 'declined'),
  ];

  it('groups like the website: accepted, pending for me, sent and not accepted', () => {
    const groups = groupConnections(ME, rows);
    expect(groups.connections.map(r => r.id)).toEqual(['1', '2']);
    expect(groups.incoming.map(r => r.id)).toEqual(['3']);
    expect(groups.sent.map(r => r.id)).toEqual(['4', '5']);
  });

  it('never announces a decline to the sender, and lets the receiver accept later', () => {
    expect(relationship(ME, rows[4])).toEqual({ kind: 'sent', id: '5', cancellable: false });
    expect(relationship(ME, rows[3])).toEqual({ kind: 'sent', id: '4', cancellable: true });
    expect(relationship(ME, rows[5])).toEqual({ kind: 'incoming', id: '6', note: '', declinedBefore: true });
    expect(relationship(ME, rows[2])).toEqual({ kind: 'incoming', id: '3', note: 'hi', declinedBefore: false });
    expect(relationshipWith(ME, 'b', rows)).toEqual({ kind: 'connected', id: '2' });
    expect(relationshipWith(ME, 'zzz', rows)).toEqual({ kind: 'none' });
  });

  it('lets young people and verified mentors network, never employers', () => {
    expect(networkable({ role: 'youth' })).toBe(true);
    expect(networkable({ role: 'experienced' })).toBe(true);
    expect(networkable({ role: 'experienced', is_verified: false })).toBe(false);
    expect(networkable({ role: 'employer', is_verified: true })).toBe(false);
  });
});

describe('anonymous profiles', () => {
  it('hides name and photo from others, never from the person or for employers', () => {
    const hidden = person('x', { is_anonymous: true, avatar_path: 'x/a.jpg' });
    expect(displayName(hidden, ME, 'Anon')).toBe('Anon');
    expect(displayName(hidden, 'x', 'Anon')).toBe('Name x');
    expect(displayName({ ...hidden, role: 'employer' }, ME, 'Anon')).toBe('Name x');
    expect(avatarUrl('https://s.example', hidden, ME)).toBeNull();
    expect(avatarUrl('https://s.example/', hidden, 'x'))
      .toBe('https://s.example/storage/v1/object/public/avatars/x/a.jpg');
    expect(avatarUrl(undefined, hidden, 'x')).toBeNull();
  });

  it('makes initials from the first and last name', () => {
    expect(initials('Теодора Иванова Петрова')).toBe('ТП');
    expect(initials('elena')).toBe('EL');
    expect(initials('  ')).toBe('?');
  });
});

describe('discover', () => {
  const me = person(ME, { skills: ['Figma', 'CSS'], city: 'Sofia', dream: 'Graphic designer' });
  const people = [
    person('a', { skills: ['figma'], city: 'Varna' }),
    person('b', { role: 'experienced', city: ' sofia ', dream: 'Senior graphic designer', skills: ['CSS', 'Figma'] }),
    person('c', { headline: 'Nurse', dream: 'Nurse' }),
    person('d', { is_anonymous: true, full_name: 'Secret Person', skills: ['Excel'] }),
  ];

  it('scores like the website: dream 3, each shared skill 1, same city 1, mentor 1', () => {
    expect(match(me, people[1])).toMatchObject({ dream: true, shared: 2, city: true, mentor: true, score: 7 });
    expect(matchTags(match(me, people[1]), strings.en.reason))
      .toEqual(['Same dream', '2 shared skills', 'Same city', 'Mentor']);
    expect(matchTags(match(me, people[0]), strings.bg.reason)).toEqual(['1 общо умение']);
  });

  it('ranks suggestions and skips people already linked', () => {
    const result = discover(me, people, new Set(['a']), '', '');
    expect(result.map(r => r.person.id)).toEqual(['b', 'c', 'd']);
  });

  it('searches name, headline, city, dream and skills, and keeps linked people in results', () => {
    expect(discover(me, people, new Set(['c']), 'nurse', '').map(r => r.person.id)).toEqual(['c']);
    expect(discover(me, people, new Set(), 'figma', '').map(r => r.person.id)).toEqual(['b', 'a']);
    expect(discover(me, people, new Set(['b']), '', 'experienced').map(r => r.person.id)).toEqual(['b']);
  });

  it('never matches an anonymous person by their hidden name', () => {
    expect(discover(me, people, new Set(), 'secret', '')).toEqual([]);
    expect(discover(me, people, new Set(), 'excel', '').map(r => r.person.id)).toEqual(['d']);
  });

  it('ignores words of two letters or fewer, like the website', () => {
    expect(discover(me, people, new Set(), 'a b', '')).toHaveLength(4);
  });
});

describe('bridge fields', () => {
  it('uses the website form names', () => {
    expect(requestFields('id1', '  hello  ')).toEqual({ addressee_id: 'id1', note: 'hello' });
    expect(requestFields('id1', 'x'.repeat(400)).note).toHaveLength(300);
    expect(responseFields('c1', true)).toEqual({ id: 'c1', accept: '1' });
    expect(responseFields('c1', false)).toEqual({ id: 'c1', accept: '0' });
    expect(removeFields('c1')).toEqual({ id: 'c1' });
    expect(reportFields('p1', ' spam ')).toEqual({ reported_id: 'p1', target: 'profile', reason: 'spam' });
  });
});

describe('formatting', () => {
  it('formats achievement dates in both languages', () => {
    expect(formatDay('en', '2026-03-12')).toBe('12 March 2026');
    expect(formatDay('bg', '2026-03-12')).toBe('12 март 2026');
  });

  it('describes a listing like the website', () => {
    const listing = {
      id: 'l', company: 'Acme', title: 'Intern', city: 'Plovdiv', workplace: 'onsite', paid: true, pay_text: '',
      created_at: '2026-01-01T00:00:00Z',
    };
    expect(listingMeta(listing, strings.en)).toBe('Acme · Plovdiv · Paid');
    expect(listingMeta({ ...listing, workplace: 'remote', paid: false }, strings.bg))
      .toBe('Acme · Дистанционно · Неплатено');
    expect(listingMeta({ ...listing, city: '', pay_text: '1200 лв.' }, strings.en))
      .toBe('Acme · On-site · 1200 лв.');
  });

  it('marks listings younger than 48 hours as new', () => {
    const now = Date.parse('2026-05-10T12:00:00Z');
    expect(isFresh('2026-05-09T12:00:00Z', now)).toBe(true);
    expect(isFresh('2026-05-08T11:00:00Z', now)).toBe(false);
  });
});
