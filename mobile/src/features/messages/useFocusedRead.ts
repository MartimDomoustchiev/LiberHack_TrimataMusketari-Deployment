import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type RefObject } from 'react';
import { AppState } from 'react-native';
import { pollInterval } from './model';

/**
 * Runs `read` when the screen gets focus and every 15 s while it stays focused and the app is in front
 * (no realtime subscription). `paused` holds polling back, e.g. while a message is being sent.
 */
export function useFocusedRead<T>(
  read: (signal: AbortSignal) => Promise<T>,
  paused?: RefObject<boolean>,
) {
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const focused = useRef(false);
  const request = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    request.current?.abort();
    request.current = null;
  }, []);

  const refresh = useCallback(async () => {
    if (!focused.current || paused?.current || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    try {
      const result = await read(controller.signal);
      if (!controller.signal.aborted) {
        setData(result);
        setFailed(false);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) request.current = null;
    }
  }, [paused, read]);

  useFocusEffect(useCallback(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    function activate(active: boolean) {
      clearInterval(timer);
      focused.current = active;
      if (active) {
        void refresh();
        timer = setInterval(refresh, pollInterval);
      } else {
        cancel();
      }
    }
    activate(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
    const subscription = AppState.addEventListener('change', state => activate(state === 'active'));
    return () => {
      subscription.remove();
      activate(false);
    };
  }, [cancel, refresh]));

  return { data, setData, failed, refresh, cancel };
}
