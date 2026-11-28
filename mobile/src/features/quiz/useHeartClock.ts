import { useEffect, useReducer } from 'react';
import type { QuizHeartsRow } from './model';
import { currentHearts, msUntilNextHeart } from './rules';

/** Wake on the displayed minute (or refill) boundary. Recompute from the timestamp after backgrounding. */
export function useHeartClock(row: QuizHeartsRow | null | undefined) {
  const [tick, wake] = useReducer((n: number) => n + 1, 0);
  const now = new Date();
  const hearts = currentHearts(row?.hearts, row?.updated_at, now);
  const { hearts: stored, updated_at: updatedAt } = row ?? {};
  useEffect(() => {
    if (stored === undefined || !updatedAt) return;
    const ms = msUntilNextHeart(stored, updatedAt);
    if (ms <= 0) return;
    const timer = setTimeout(wake, ms % 60_000 || 60_000);
    return () => clearTimeout(timer);
  }, [stored, updatedAt, tick]);
  const wait = row ? msUntilNextHeart(row.hearts, row.updated_at, now) : 0;
  return { hearts, minutes: Math.ceil(wait / 60_000) };
}
