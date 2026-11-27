import { useCallback } from 'react';
import { useApp } from '@/lib/app-context';
import { loadLatest } from './data';
import { unreadCount } from './model';
import { useFocusedRead } from './useFocusedRead';

/**
 * Conversations whose newest message is from the other person: the ones the website's inbox marks
 * with a dot. Refreshed when the screen that shows it gets focus and every 15 s while it stays open.
 */
export function useUnreadCount(): number {
  const { session } = useApp();
  const userId = session?.user.id;
  const read = useCallback(async (signal: AbortSignal) => {
    if (!userId) return { userId, count: 0 };
    const latest = await loadLatest(userId, signal);
    return { userId, count: unreadCount(latest, userId) };
  }, [userId]);
  const { data } = useFocusedRead(read);
  return data && data.userId === userId ? data.count : 0;
}
