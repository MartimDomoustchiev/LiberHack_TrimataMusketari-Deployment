import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadBoard } from './data';
import { mergePage, type Filters, type ListingCard } from './listings';

/**
 * Loads on first focus and quietly reloads on every return (a mutation in another screen may have
 * changed the data). The previous data stays on screen while it reloads; answers to an older
 * request are ignored.
 */
export function useFocusedRead<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const request = ++generation.current;
    setError(false);
    try {
      const result = await load();
      if (request === generation.current) setData(result);
    } catch {
      if (request === generation.current) setError(true);
    }
  }, [load]);
  useFocusEffect(useCallback(() => {
    void reload();
  }, [reload]));
  return { data, error, reload, setData };
}

export type BoardPhase = 'loading' | 'refreshing' | 'more' | 'ready' | 'error';

/**
 * The board list: reloads from the first page when the filters change, appends pages of 12 on
 * scroll and keeps what is loaded when the person comes back from a listing.
 */
export function useBoard(filters: Filters) {
  const [rows, setRows] = useState<ListingCard[]>([]);
  const [counts, setCounts] = useState({ total: 0, fresh: 0 });
  const [phase, setPhase] = useState<BoardPhase>('loading');
  const [more, setMore] = useState(false);
  const request = useRef(0);
  const nextPage = useRef(0);
  const failedMore = useRef(false);

  const read = useCallback(async (mode: 'loading' | 'refreshing' | 'more') => {
    const version = ++request.current;
    const page = mode === 'more' ? nextPage.current : 0;
    if (mode === 'loading') setRows([]);
    setPhase(mode);
    try {
      const result = await loadBoard(filters, page);
      if (version !== request.current) return;
      setRows(previous => (page === 0 ? result.rows : mergePage(previous, result.rows)));
      if (page === 0) setCounts({ total: result.total, fresh: result.fresh });
      nextPage.current = page + 1;
      failedMore.current = false;
      setMore(result.more);
      setPhase('ready');
    } catch {
      if (version !== request.current) return;
      failedMore.current = mode === 'more';
      setPhase('error');
    }
  }, [filters]);

  useEffect(() => {
    void read('loading');
  }, [read]);

  return {
    rows,
    counts,
    phase,
    more,
    refresh: () => void read('refreshing'),
    next: () => {
      if (phase === 'ready' && more) void read('more');
    },
    retry: () => void read(failedMore.current ? 'more' : 'loading'),
  };
}

/**
 * One write at a time (a synchronous lock stops double taps). `current()` tells a finished request
 * whether the screen is still the one that started it, so a late answer cannot navigate away.
 */
export function useActionLock() {
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  const visit = useRef(0);
  useFocusEffect(useCallback(() => () => {
    visit.current++;
  }, []));
  const run = useCallback(async (task: (current: () => boolean) => Promise<void>) => {
    if (active.current) return;
    const version = visit.current;
    active.current = true;
    setBusy(true);
    try {
      await task(() => version === visit.current);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}
