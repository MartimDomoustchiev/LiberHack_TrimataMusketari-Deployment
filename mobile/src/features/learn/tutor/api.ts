import { fetch } from 'expo/fetch';
import type { Language } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import {
  parseHistory, readErrorText, TUTOR_HISTORY_LIMIT, type AskOutcome, type ChatMessage, type TutorContext,
} from './model';
import { strings } from './strings';

/** What the website's tutor route sends back for a 200: text chunks, as they are written. */
type TextBody = { body: ReadableStream<Uint8Array> | null; text(): Promise<string> };

/**
 * Reads the answer. Where the response body is a stream (`expo/fetch` on the phone, `fetch` in current browsers) the
 * text is shown as chunks arrive; where it is not, the whole body is read at the end. The bytes are decoded as one
 * UTF-8 stream, so a Bulgarian letter that is split between two chunks is still one letter. `empty` is the outcome
 * of an answer without any text.
 */
async function readAnswer(
  response: TextBody, signal: AbortSignal, onText: (text: string) => void, empty: AskOutcome,
): Promise<AskOutcome> {
  let text = '';
  const show = (piece: string) => {
    if (!piece) return;
    text += piece;
    onText(text);
  };
  const finished = (): AskOutcome => {
    if (signal.aborted) return { kind: 'aborted', text };
    // the route answers its first words before 200 is sent, so an empty answer is not a real one
    return text ? { kind: 'ok', text } : empty;
  };

  const body = response.body;
  if (!body || typeof body.getReader !== 'function') {
    try {
      show(await response.text());
    } catch {
      return { kind: signal.aborted ? 'aborted' : 'interrupted', text };
    }
    return finished();
  }

  const reader = body.getReader();
  // Cancel the reader ourselves, so a closed sheet stops the download the same way whichever fetch made the stream.
  const stop = () => void reader.cancel().catch(() => {});
  signal.addEventListener('abort', stop);
  if (signal.aborted) stop();
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      show(decoder.decode(value, { stream: true }));
    }
    show(decoder.decode());
  } catch {
    return { kind: signal.aborted ? 'aborted' : 'interrupted', text };
  } finally {
    signal.removeEventListener('abort', stop);
    try {
      reader.releaseLock();
    } catch {
      // a read that was cancelled is still settling; the stream is finished with either way
    }
  }
  return finished();
}

/**
 * Asks the website's AI tutor (POST /api/learn/tutor) for the user of the app's access token, and hands the answer over
 * as it grows: `onText` gets all the text so far each time. The route's own refusals (a flagged question, the daily
 * limit, a lesson that is gone) are JSON `{ error }` in the language of `x-lang`, shown as they are. A 401 means the
 * session is over: the app signs out locally, as the bridge does.
 */
export async function askTutor({ context, message, language, signal, onText }: {
  context: TutorContext; message: string; language: Language; signal: AbortSignal; onText: (text: string) => void;
}): Promise<AskOutcome> {
  const s = strings[language];
  const unavailable: AskOutcome = { kind: 'error', message: s.unavailable };
  const aborted: AskOutcome = { kind: 'aborted', text: '' };
  const signedOut = async (): Promise<AskOutcome> => {
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // the answer below is what matters
    }
    return { kind: 'unauthorized' };
  };

  const base = process.env.EXPO_PUBLIC_WEB_URL;
  if (!base) return unavailable;
  if (signal.aborted) return aborted;
  try {
    // a fresh access token for every question; the refresh token never leaves the phone
    const { data, error } = await supabase.auth.getSession();
    if (error) return unavailable;
    const token = data.session?.access_token;
    if (!token) return await signedOut();

    const response = await fetch(`${base.replace(/\/$/, '')}/api/learn/tutor`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'x-lang': language, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...context, message }),
      signal,
    });
    if (response.status === 401) return await signedOut();
    if (!response.ok) {
      const payload: unknown = await response.json().catch(() => null);
      if (signal.aborted) return aborted;
      // not JSON (for example a bot check page in front of the website): our own words
      return { kind: 'error', message: readErrorText(payload) ?? s.unavailable };
    }
    // a captive portal can answer 200 with a web page
    if (!response.headers.get('content-type')?.toLowerCase().startsWith('text/plain')) return unavailable;

    return await readAnswer(response, signal, onText, unavailable);
  } catch {
    return signal.aborted ? aborted : unavailable;
  }
}

/** Fetching earlier messages must not keep the Send button waiting for a stalled connection. */
export const HISTORY_TIMEOUT_MS = 10_000;

/**
 * The learner's earlier conversation in this lesson, oldest first, the latest 20 (they read their own `tutor_messages`
 * rows through row-level security). `null` when it could not be read, so the sheet may try again the next time it opens;
 * a lesson with no messages is `[]`.
 */
export async function loadTutorHistory(userId: string, lessonId: string): Promise<ChatMessage[] | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HISTORY_TIMEOUT_MS);
  try {
    const { data, error } = await supabase.from('tutor_messages')
      .select('id, message_role, message_content')
      .eq('lesson_id', lessonId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(TUTOR_HISTORY_LIMIT)
      .abortSignal(controller.signal);
    return error ? null : parseHistory(data);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
