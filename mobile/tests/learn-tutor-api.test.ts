import { fetch } from 'expo/fetch';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askTutor, HISTORY_TIMEOUT_MS, loadTutorHistory } from '../src/features/learn/tutor/api';
import type { AskOutcome, TutorContext } from '../src/features/learn/tutor/model';
import { strings } from '../src/features/learn/tutor/strings';
import { supabase } from '../src/lib/supabase';

// expo/fetch and the supabase client load native modules; the tests use fakes (no network, no database)
vi.mock('expo/fetch', () => ({ fetch: vi.fn() }));
vi.mock('../src/lib/supabase', () => ({
  supabase: { auth: { getSession: vi.fn(), signOut: vi.fn() }, from: vi.fn() },
}));

const LESSON = '0f8b3c2e-1111-4222-8333-444455556666';
const lessonContext: TutorContext = { lessonId: LESSON, mode: 'lesson' };
const exerciseContext: TutorContext = { lessonId: LESSON, mode: 'exercise', questionId: 'q1', checked: false };
const encoder = new TextEncoder();
const textHeaders = { 'Content-Type': 'text/plain; charset=utf-8' };

type Streamed = { response: Response; push(chunk: string | Uint8Array): void; close(): void; fail(error: Error): void; cancelled: ReturnType<typeof vi.fn> };

/** A response whose body the test feeds by hand, so it can look at the app between two chunks. */
function liveResponse(init: ResponseInit = { status: 200, headers: textHeaders }): Streamed {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const cancelled = vi.fn();
  const body = new ReadableStream<Uint8Array>({ start: c => { controller = c; }, cancel: cancelled });
  return {
    response: new Response(body, init),
    cancelled,
    push: chunk => controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk),
    close: () => controller.close(),
    fail: error => controller.error(error),
  };
}

function wholeResponse(chunks: Uint8Array[], init: ResponseInit = { status: 200, headers: textHeaders }) {
  return new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  }), init);
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function ask(over: Partial<Parameters<typeof askTutor>[0]> = {}) {
  const texts: string[] = [];
  const outcome = await askTutor({
    context: lessonContext, message: 'What is flex?', language: 'en', signal: new AbortController().signal,
    onText: text => texts.push(text), ...over,
  });
  return { outcome, texts };
}

beforeEach(() => {
  vi.stubEnv('EXPO_PUBLIC_WEB_URL', 'https://app.example/');
  vi.mocked(fetch).mockReset();
  vi.mocked(supabase.auth.getSession).mockReset().mockResolvedValue({ data: { session: { access_token: 'token-1' } }, error: null } as never);
  vi.mocked(supabase.auth.signOut).mockReset().mockResolvedValue({ error: null } as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('askTutor: the request', () => {
  it('posts to the tutor route with the access token, the language and a JSON body', async () => {
    const controller = new AbortController();
    vi.mocked(fetch).mockResolvedValue(wholeResponse([encoder.encode('Hi')]) as never);
    await ask({ context: exerciseContext, message: 'Give me a hint', language: 'bg', signal: controller.signal });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe('https://app.example/api/learn/tutor');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({ Authorization: 'Bearer token-1', 'x-lang': 'bg', 'Content-Type': 'application/json' });
    expect(init?.signal).toBe(controller.signal);
    expect(JSON.parse(init?.body as string)).toEqual({
      lessonId: LESSON, mode: 'exercise', questionId: 'q1', checked: false, message: 'Give me a hint',
    });
  });

  it('sends no field that does not apply: a lesson question has no questionId, checked or sectionId', async () => {
    vi.mocked(fetch).mockResolvedValue(wholeResponse([encoder.encode('Hi')]) as never);
    await ask({ message: 'Explain' });
    const body = vi.mocked(fetch).mock.calls[0][1]?.body as string;
    expect(Object.keys(JSON.parse(body)).sort()).toEqual(['lessonId', 'message', 'mode']);
    expect(body).not.toContain('undefined');
    expect(body).not.toContain('null');
  });

  it('sends x-lang: en for English and takes a base address with or without a trailing slash', async () => {
    vi.stubEnv('EXPO_PUBLIC_WEB_URL', 'https://app.example');
    vi.mocked(fetch).mockResolvedValue(wholeResponse([encoder.encode('Hi')]) as never);
    await ask({ language: 'en' });
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe('https://app.example/api/learn/tutor');
    expect((vi.mocked(fetch).mock.calls[0][1]?.headers as Record<string, string>)['x-lang']).toBe('en');
  });

  it('sends the access token that is current when the question is asked', async () => {
    vi.mocked(fetch).mockImplementation(async () => wholeResponse([encoder.encode('Hi')]) as never);
    await ask();
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: { access_token: 'token-2' } }, error: null } as never);
    await ask();
    const tokens = vi.mocked(fetch).mock.calls.map(([, init]) => (init?.headers as Record<string, string>).Authorization);
    expect(tokens).toEqual(['Bearer token-1', 'Bearer token-2']);
  });
});

describe('askTutor: the streamed answer', () => {
  it('shows the text as chunks arrive, all the text so far each time', async () => {
    const live = liveResponse();
    vi.mocked(fetch).mockResolvedValue(live.response as never);
    const texts: string[] = [];
    const pending = askTutor({
      context: lessonContext, message: 'Q', language: 'en', signal: new AbortController().signal, onText: text => texts.push(text),
    });

    live.push('Look at ');
    await vi.waitFor(() => expect(texts).toEqual(['Look at ']));
    // the answer is on screen while the rest is still being written
    live.push('the child ');
    await vi.waitFor(() => expect(texts).toEqual(['Look at ', 'Look at the child ']));
    live.push('elements.');
    live.close();

    expect(await pending).toEqual({ kind: 'ok', text: 'Look at the child elements.' });
    expect(texts.at(-1)).toBe('Look at the child elements.');
  });

  it('decodes a character that is split between two chunks, at every possible split', async () => {
    // 2-byte Cyrillic letters, the 3-byte quotation mark and a 4-byte emoji
    const answer = 'Здравей! „flex“ е оста 😀.';
    const bytes = encoder.encode(answer);
    for (let split = 1; split < bytes.length; split += 1) {
      vi.mocked(fetch).mockResolvedValue(wholeResponse([bytes.slice(0, split), bytes.slice(split)]) as never);
      const { outcome, texts } = await ask();
      expect(outcome, `split at byte ${split}`).toEqual({ kind: 'ok', text: answer });
      // no half-letter ever reaches the screen
      for (const text of texts) expect(text).not.toContain('�');
    }
  });

  it('decodes an answer that arrives one byte at a time', async () => {
    const answer = 'Контейнерите групират елементи.';
    const chunks = [...encoder.encode(answer)].map(byte => Uint8Array.of(byte));
    vi.mocked(fetch).mockResolvedValue(wholeResponse(chunks) as never);
    const { outcome, texts } = await ask();
    expect(outcome).toEqual({ kind: 'ok', text: answer });
    for (const text of texts) expect(text).not.toContain('�');
  });

  it('an empty 200 is not an answer', async () => {
    vi.mocked(fetch).mockResolvedValue(wholeResponse([]) as never);
    expect((await ask()).outcome).toEqual({ kind: 'error', message: strings.en.unavailable });
  });

  it('a 200 that is not text (a captive portal page) is not an answer either', async () => {
    vi.mocked(fetch).mockResolvedValue(wholeResponse([encoder.encode('<html>Wi-Fi login</html>')],
      { status: 200, headers: { 'Content-Type': 'text/html' } }) as never);
    const { outcome, texts } = await ask({ language: 'bg' });
    expect(outcome).toEqual({ kind: 'error', message: strings.bg.unavailable });
    expect(texts).toEqual([]);
  });
});

describe('askTutor: the whole-body fallback', () => {
  /** What a platform without streaming bodies gives: no `body`, only `text()`. */
  const noStream = (text: string | (() => Promise<string>)) => ({
    ok: true, status: 200, headers: new Headers(textHeaders), body: null,
    text: typeof text === 'string' ? async () => text : text,
  });

  it('reads the whole body at once', async () => {
    vi.mocked(fetch).mockResolvedValue(noStream('Целият отговор наведнъж.') as never);
    const { outcome, texts } = await ask();
    expect(outcome).toEqual({ kind: 'ok', text: 'Целият отговор наведнъж.' });
    expect(texts).toEqual(['Целият отговор наведнъж.']);
  });

  it('is used when the body has no reader', async () => {
    vi.mocked(fetch).mockResolvedValue({ ...noStream('Whole'), body: {} } as never);
    expect((await ask()).outcome).toEqual({ kind: 'ok', text: 'Whole' });
  });

  it('a body that fails is an interrupted answer, and a closed sheet is an abort', async () => {
    vi.mocked(fetch).mockResolvedValue(noStream(async () => { throw new Error('connection lost'); }) as never);
    expect((await ask()).outcome).toEqual({ kind: 'interrupted', text: '' });

    const controller = new AbortController();
    vi.mocked(fetch).mockResolvedValue(noStream(async () => { controller.abort(); throw new Error('aborted'); }) as never);
    expect((await ask({ signal: controller.signal })).outcome).toEqual({ kind: 'aborted', text: '' });
  });
});

describe('askTutor: the route\'s refusals', () => {
  it.each([
    [400, 'Send a question between 1 and 500 characters.'],
    [403, 'The AI tutor is available to learners.'],
    [404, 'This lesson is unavailable. Open it again from your learning path.'],
    [429, 'You have used today\'s AI limit.'],
    [503, 'The AI tutor is temporarily unavailable. Try again in a moment.'],
  ])('shows the server\'s own text for %i', async (status, error) => {
    vi.mocked(fetch).mockResolvedValue(json({ error }, status) as never);
    const { outcome, texts } = await ask();
    expect(outcome).toEqual({ kind: 'error', message: error });
    expect(texts).toEqual([]);
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('a 401 means signed out: the app signs out on this phone and says so', async () => {
    vi.mocked(fetch).mockResolvedValue(json({ error: 'Sign in to ask the AI tutor.' }, 401) as never);
    expect((await ask()).outcome).toEqual({ kind: 'unauthorized' });
    expect(supabase.auth.signOut).toHaveBeenCalledExactlyOnceWith({ scope: 'local' });
  });

  it('uses its own words, in the app\'s language, when the refusal is not the route\'s JSON', async () => {
    for (const language of ['bg', 'en'] as const) {
      for (const response of [
        new Response('<html>Checking your browser</html>', { status: 403, headers: { 'Content-Type': 'text/html' } }),
        new Response('', { status: 502 }),
        json({ message: 'no error field' }, 500),
        json({ error: '' }, 500),
      ]) {
        vi.mocked(fetch).mockResolvedValue(response as never);
        expect((await ask({ language })).outcome).toEqual({ kind: 'error', message: strings[language].unavailable });
      }
    }
  });

  it('is unauthorized without calling the website when there is no session', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null }, error: null } as never);
    expect((await ask()).outcome).toEqual({ kind: 'unauthorized' });
    expect(fetch).not.toHaveBeenCalled();
    expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('is unavailable, without calling the website, when the session cannot be read or the address is missing', async () => {
    vi.mocked(supabase.auth.getSession).mockResolvedValue({ data: { session: null }, error: new Error('storage') } as never);
    expect((await ask()).outcome).toEqual({ kind: 'error', message: strings.en.unavailable });
    vi.mocked(supabase.auth.getSession).mockRejectedValue(new Error('storage'));
    expect((await ask()).outcome).toEqual({ kind: 'error', message: strings.en.unavailable });

    vi.stubEnv('EXPO_PUBLIC_WEB_URL', '');
    expect((await ask({ language: 'bg' })).outcome).toEqual({ kind: 'error', message: strings.bg.unavailable });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is unavailable when the network fails before any answer', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('Network request failed'));
    expect((await ask({ language: 'bg' })).outcome).toEqual({ kind: 'error', message: strings.bg.unavailable });
  });
});

describe('askTutor: a dropped stream and the abort', () => {
  it('keeps what arrived when the stream drops, and says it was interrupted', async () => {
    const live = liveResponse();
    vi.mocked(fetch).mockResolvedValue(live.response as never);
    const texts: string[] = [];
    const pending = askTutor({
      context: lessonContext, message: 'Q', language: 'en', signal: new AbortController().signal, onText: text => texts.push(text),
    });
    live.push('Half an answ');
    await vi.waitFor(() => expect(texts).toEqual(['Half an answ']));
    live.fail(new Error('network connection was lost'));

    expect(await pending).toEqual({ kind: 'interrupted', text: 'Half an answ' });
  });

  it('a stream that drops before any text is interrupted with no text', async () => {
    const live = liveResponse();
    vi.mocked(fetch).mockResolvedValue(live.response as never);
    const pending = ask();
    live.fail(new Error('lost'));
    expect((await pending).outcome).toEqual({ kind: 'interrupted', text: '' });
  });

  it('stops reading when the sheet closes: the reader is cancelled and what arrived is kept', async () => {
    const live = liveResponse();
    vi.mocked(fetch).mockResolvedValue(live.response as never);
    const controller = new AbortController();
    const texts: string[] = [];
    const pending = askTutor({
      context: lessonContext, message: 'Q', language: 'en', signal: controller.signal, onText: text => texts.push(text),
    });
    live.push('Look ');
    await vi.waitFor(() => expect(texts).toEqual(['Look ']));

    controller.abort();
    const outcome: AskOutcome = await pending;
    expect(outcome).toEqual({ kind: 'aborted', text: 'Look ' });
    expect(live.cancelled).toHaveBeenCalledTimes(1);
  });

  it('closing the sheet is an abort, not an error, when the answer has not started', async () => {
    const controller = new AbortController();
    vi.mocked(fetch).mockImplementation((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
    }));
    const pending = ask({ signal: controller.signal });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    controller.abort();
    expect((await pending).outcome).toEqual({ kind: 'aborted', text: '' });
  });

  it('does nothing at all for a request that was already aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    expect((await ask({ signal: controller.signal })).outcome).toEqual({ kind: 'aborted', text: '' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('an abort while the refusal is being read is still an abort', async () => {
    const controller = new AbortController();
    vi.mocked(fetch).mockResolvedValue({
      ok: false, status: 429, headers: new Headers(), json: async () => { controller.abort(); return { error: 'Limit' }; },
    } as never);
    expect((await ask({ signal: controller.signal })).outcome).toEqual({ kind: 'aborted', text: '' });
  });
});

describe('loadTutorHistory', () => {
  type Result = { data: unknown; error: { code: string } | null };

  /** The chain the tutor_messages query goes through; `abortSignal` ends it, like awaiting the builder. */
  function table(result: (signal: AbortSignal) => Promise<Result>) {
    const query = {
      select: vi.fn(() => query), eq: vi.fn(() => query), order: vi.fn(() => query), limit: vi.fn(() => query),
      abortSignal: vi.fn((signal: AbortSignal) => result(signal)),
    };
    vi.mocked(supabase.from).mockReturnValue(query as never);
    return query;
  }
  const row = (n: number) => ({ id: `m${n}`, message_role: n % 2 ? 'user' : 'assistant', message_content: `text ${n}` });

  it('reads this user\'s messages of this lesson, newest 20 first from the database, and shows them oldest first', async () => {
    const query = table(async () => ({ data: Array.from({ length: 22 }, (_, i) => row(22 - i)), error: null }));
    const chat = await loadTutorHistory('user-1', LESSON);

    expect(supabase.from).toHaveBeenCalledExactlyOnceWith('tutor_messages');
    expect(query.select).toHaveBeenCalledWith('id, message_role, message_content');
    expect(query.eq.mock.calls).toEqual([['lesson_id', LESSON], ['user_id', 'user-1']]);
    expect(query.order.mock.calls).toEqual([['created_at', { ascending: false }], ['id', { ascending: false }]]);
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(chat).toHaveLength(20);
    expect(chat?.[0]).toEqual({ id: 'm3', role: 'user', content: 'text 3' });
    expect(chat?.at(-1)?.id).toBe('m22');
  });

  it('is an empty chat for a lesson without messages', async () => {
    table(async () => ({ data: [], error: null }));
    expect(await loadTutorHistory('user-1', LESSON)).toEqual([]);
  });

  it('drops rows that are not messages', async () => {
    table(async () => ({ data: [row(2), { id: 'x' }, null, row(1)], error: null }));
    expect((await loadTutorHistory('user-1', LESSON))?.map(message => message.id)).toEqual(['m1', 'm2']);
  });

  it('is null when it cannot be read (an error, a table that is not set up yet, a thrown failure)', async () => {
    table(async () => ({ data: null, error: { code: 'PGRST205' } }));
    expect(await loadTutorHistory('user-1', LESSON)).toBeNull();
    table(async () => { throw new Error('network'); });
    expect(await loadTutorHistory('user-1', LESSON)).toBeNull();
  });

  it('gives up on a stalled connection, so Send never waits for ever', async () => {
    vi.useFakeTimers();
    table(signal => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    const pending = loadTutorHistory('user-1', LESSON);
    await vi.advanceTimersByTimeAsync(HISTORY_TIMEOUT_MS - 1);
    let settled = false;
    void pending.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toBeNull();
  });
});
