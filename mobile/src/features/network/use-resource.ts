import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

type State<T> = { value?: T; error?: unknown; loading: boolean };

/**
 * Loads data whenever the screen gains focus. The last loaded value stays on screen while it refreshes,
 * and only the newest load may publish its result. `load` must be stable (wrap it in useCallback).
 */
export function useResource<T>(load: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ loading: true });
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const run = useCallback(async (pulled: boolean) => {
    const id = ++latest.current;
    if (pulled) setRefreshing(true);
    try {
      const value = await load();
      if (id === latest.current) setState({ value, loading: false });
    } catch (error) {
      if (id === latest.current) setState(previous => ({ value: previous.value, error, loading: false }));
    } finally {
      if (id === latest.current) setRefreshing(false);
    }
  }, [load]);

  useFocusEffect(useCallback(() => {
    void run(false);
    return () => {
      latest.current += 1;
      setRefreshing(false);
    };
  }, [run]));

  const refresh = useCallback(() => run(true), [run]);
  const reload = useCallback(() => run(false), [run]);
  return { ...state, refreshing, refresh, reload };
}
