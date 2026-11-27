import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { useApp } from '@/lib/app-context';
import { callAction, type BridgeResponse, type MobileAction } from '@/lib/bridge';
import { useFeatureStrings } from '@/lib/feature-strings';
import { strings } from './strings';

/** A message shown next to the part of the screen it is about (`place`). */
export type Feedback = { place: string; error: boolean; text: string };

// A message from a form screen for the screen it returns to ("Logged. Your path moved forward!").
let carried: Feedback | null = null;
export function carryFeedback(feedback: Feedback) {
  carried = feedback;
}

/**
 * Loads a screen's data on focus (so it is fresh after a form screen closes), offers pull-to-refresh,
 * and runs one write at a time: through the website's bridge, or a direct write the app already uses.
 * After every write the screen and the shared app data (Map, Quests, Profile) are read again, also after
 * an error, because a slow AI action can time out on the phone and still finish on the server.
 */
export function useProgressScreen<T>(load: (userId: string) => Promise<T>) {
  const { session, language, refresh } = useApp();
  const labels = useFeatureStrings(strings);
  const userId = session?.user.id;
  const [snapshot, setSnapshot] = useState<{ userId: string; data: T } | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [pending, setPending] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const version = useRef(0);
  const locked = useRef(false);

  const reload = useCallback(async () => {
    if (!userId) return;
    const request = ++version.current;
    setLoadError(false);
    try {
      const data = await load(userId);
      if (request === version.current) setSnapshot({ userId, data });
    } catch {
      if (request === version.current) setLoadError(true);
    }
  }, [load, userId]);

  useFocusEffect(useCallback(() => {
    if (carried) {
      setFeedback(carried);
      carried = null;
    }
    void reload();
    return () => {
      version.current += 1;
    };
  }, [reload]));

  const pull = useCallback(async () => {
    setPulling(true);
    try {
      await Promise.all([reload(), refresh()]);
    } finally {
      setPulling(false);
    }
  }, [reload, refresh]);

  async function run(place: string, write: () => Promise<BridgeResponse | void>, success = '') {
    if (locked.current) return false;
    locked.current = true;
    setPending(place);
    setFeedback(null);
    let signedOut = false;
    let ok = false;
    let message: Feedback | null = null;
    try {
      const result = await write();
      if (result?.kind === 'unauthorized') {
        signedOut = true;
      } else if (result?.kind === 'error') {
        message = { place, error: true, text: result.message };
      } else {
        ok = true;
        const text = (result?.kind === 'ok' && result.message) || success;
        if (text) message = { place, error: false, text };
      }
    } catch {
      message = { place, error: true, text: labels.writeError };
    } finally {
      // the message appears together with the fresh data it is about
      if (!signedOut) await Promise.all([reload(), refresh()]).catch(() => undefined);
      setFeedback(message);
      locked.current = false;
      setPending('');
    }
    return ok;
  }

  function submit(place: string, action: MobileAction, fields: Record<string, string>, success = '') {
    return run(place, () => callAction(action, fields, language), success);
  }

  const data = snapshot && snapshot.userId === userId ? snapshot.data : null;
  return {
    data,
    userId: userId ?? '',
    language,
    loadError,
    reload,
    pull,
    pulling,
    pending,
    busy: pending !== '',
    feedback,
    setFeedback,
    run,
    submit,
  };
}
