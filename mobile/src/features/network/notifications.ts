import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useApp } from '@/lib/app-context';
import { supabase } from '@/lib/supabase';
import type { Identity } from './model';
import {
  buildNotifications, seenAtFrom, windowStart,
  type ApplicationRow, type MessageRow, type RequestRow,
} from './notification-items';

/** The website keeps "seen" in a browser cookie; the app keeps it on the phone. */
export const SEEN_KEY = 'notifications-seen-at';

const listeners = new Set<() => void>();

/** Tell every badge to recount (after the list was opened, or after a network change). */
export function notifyNotificationsChanged() {
  for (const listener of listeners) listener();
}

async function readSeenAt(now: number) {
  const raw = await AsyncStorage.getItem(SEEN_KEY).catch(() => null);
  return seenAtFrom(raw, now);
}

/** Everything up to `time` counts as seen (website: markNotificationsSeen when the bell opens). */
export async function markNotificationsSeen(time: number) {
  await AsyncStorage.setItem(SEEN_KEY, new Date(time).toISOString()).catch(() => undefined);
  notifyNotificationsChanged();
}

/**
 * Mirrors loadNotifications in src/lib/notifications.ts for a young person: new messages, connection
 * requests waiting for an answer and updates on their applications, read with their own session.
 */
export async function loadNotifications(viewer: string, now = Date.now()) {
  const since = windowStart(now);
  const [seenAt, messages, requests, applications] = await Promise.all([
    readSeenAt(now),
    supabase.from('messages').select('created_at')
      .eq('recipient_id', viewer).gte('created_at', since)
      .order('created_at', { ascending: false }).limit(50),
    supabase.from('connections').select('id, requester_id, created_at')
      .eq('addressee_id', viewer).eq('status', 'pending')
      .order('created_at', { ascending: false }).limit(5),
    supabase.from('applications').select('id, status, updated_at, listing:listings(id, title, company)')
      .eq('applicant_id', viewer)
      .in('status', ['viewed', 'interview', 'offer', 'rejected'])
      .gte('updated_at', since)
      .order('updated_at', { ascending: false }).limit(5)
      .returns<ApplicationRow[]>(),
  ]);
  // the website shows whatever loaded; when nothing could load at all, say so instead of "nothing new"
  if (messages.error && requests.error && applications.error) throw messages.error;

  const requestRows = (requests.data ?? []) as RequestRow[];
  const people = requestRows.length
    ? await supabase.from('profiles').select('id, role, full_name, is_anonymous')
      .in('id', requestRows.map(row => row.requester_id))
    : { data: [] };
  return buildNotifications({
    viewer,
    seenAt,
    messages: (messages.data ?? []) as MessageRow[],
    requests: requestRows,
    people: (people.data ?? []) as Identity[],
    applications: applications.data ?? [],
  });
}

const REFRESH_MS = 60_000;

/** How many notifications are new since the list was last opened, for a badge. */
export function useNotificationCount() {
  const { session } = useApp();
  const viewer = session?.user.id;
  const [count, setCount] = useState(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick(value => value + 1);
    listeners.add(bump);
    const timer = setInterval(bump, REFRESH_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') bump();
    });
    return () => {
      listeners.delete(bump);
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!viewer) {
      setCount(0);
      return;
    }
    let alive = true;
    loadNotifications(viewer)
      .then(result => {
        if (alive) setCount(result.unread);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [viewer, tick]);

  return count;
}
