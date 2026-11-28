import { describe, expect, it, vi } from 'vitest';
import { parseResponse } from '../src/lib/bridge';
import { isSentRedirect } from '../src/features/internships/listings';

// the bridge reads the session from Supabase; parsing needs no session, so no React Native is loaded
vi.mock('../src/lib/supabase', () => ({ supabase: { auth: {} } }));

/** What the website's listing actions answer through the bridge, and how the app reads each answer. */
describe('internship actions through the bridge', () => {
  it('toggleSaved returns nothing: ok', async () => {
    expect(await parseResponse(Response.json({ ok: true, result: null }), 'bg')).toEqual({ kind: 'ok' });
  });

  it('applyToListing redirects to the tracker when sent, or returns the form error', async () => {
    const sent = await parseResponse(Response.json({ ok: true, redirect: '/applications?notice=sent' }), 'bg');
    expect(sent).toEqual({ kind: 'redirect', path: '/applications?notice=sent' });
    expect(sent.kind === 'redirect' && isSentRedirect(sent.path)).toBe(true);
    const message = 'Вече кандидатства за тази позиция.';
    expect(await parseResponse(Response.json({ ok: true, result: { error: message } }), 'bg'))
      .toEqual({ kind: 'error', message });
  });

  it('withdrawApplication redirects to the tracker', async () => {
    expect(await parseResponse(Response.json({ ok: true, redirect: '/applications?notice=withdrawn' }), 'en'))
      .toEqual({ kind: 'redirect', path: '/applications?notice=withdrawn' });
  });

  it('draftCoverLetter gives the text, or its error without touching the letter', async () => {
    expect(await parseResponse(Response.json({ ok: true, result: { ok: true, text: 'Здравейте!' } }), 'bg'))
      .toMatchObject({ kind: 'ok', text: 'Здравейте!' });
    const busy = 'The AI is busy right now. Your text is unchanged; try again in a minute.';
    expect(await parseResponse(Response.json({ ok: true, result: { ok: false, error: busy } }), 'en'))
      .toEqual({ kind: 'error', message: busy });
  });

  it('addSkillsToPath reports how many steps were added', async () => {
    expect(await parseResponse(Response.json({ ok: true, result: { ok: true, added: 2 } }), 'en'))
      .toMatchObject({ kind: 'ok', added: 2 });
    expect(await parseResponse(Response.json({ ok: true, result: { ok: true, added: 0 } }), 'en'))
      .toMatchObject({ kind: 'ok', added: 0 });
  });

  it('keeps the action\'s own reason code next to its message (v3 lessons: locked, ai_busy, quota ...)', async () => {
    const reply = { ok: true, result: { ok: false, reason: 'locked', error: 'Finish the lesson before.' } };
    expect(await parseResponse(Response.json(reply), 'en')).toEqual({ kind: 'error', message: 'Finish the lesson before.', reason: 'locked' });
    // a reason that is not text is ignored
    const odd = { ok: true, result: { ok: false, reason: 5, error: 'Nope.' } };
    expect(await parseResponse(Response.json(odd), 'en')).toEqual({ kind: 'error', message: 'Nope.' });
  });

  it('a bot-check HTML page or a server error never crashes the screen', async () => {
    const html = new Response('<html>Blocked</html>', { status: 403, headers: { 'content-type': 'text/html' } });
    expect(await parseResponse(html, 'en')).toEqual({ kind: 'error', message: "Couldn't reach OneForAll. Please try again." });
    expect(await parseResponse(Response.json({ error: 'server_error' }, { status: 500 }), 'bg'))
      .toEqual({ kind: 'error', message: 'Не успяхме да се свържем с OneForAll. Опитай отново.' });
    expect(await parseResponse(Response.json({ error: 'unauthorized' }, { status: 401 }), 'bg'))
      .toEqual({ kind: 'unauthorized' });
  });
});

describe('writing to the company (sendMessage replaces applying)', () => {
  it('reads a sent message as ok, with the website\'s own message', async () => {
    const res = await parseResponse(Response.json({ ok: true, result: { ok: true, message: 'Sent.' } }), 'en');
    expect(res).toMatchObject({ kind: 'ok', message: 'Sent.' });
  });

  it('reads the website\'s refusal as an error with its text', async () => {
    const res = await parseResponse(Response.json({ ok: true, result: { error: 'Messages are only about jobs.' } }), 'en');
    expect(res).toEqual({ kind: 'error', message: 'Messages are only about jobs.' });
  });
});

