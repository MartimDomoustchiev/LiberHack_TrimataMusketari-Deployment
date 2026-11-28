import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LearnWorld } from './learn-map';
import { MAX_FULL_WORLDS, mountedLearnWorlds, worldsNearViewport, type WorldOffsets } from './world-window';

type Ref<T> = { readonly current: T };

export function useLearnWorldWindow(worlds: readonly LearnWorld[] | undefined, targetId: string | undefined,
  selectedId: string | undefined, offsets: Ref<WorldOffsets>, scrollY: Ref<number>, viewport: number) {
  const frame = useRef<number | undefined>(undefined);
  const [nearby, setNearby] = useState<{ worlds: readonly LearnWorld[]; ids: string[] }>();
  const windowed = !!worlds && worlds.length > MAX_FULL_WORLDS;

  const schedule = useCallback(() => {
    if (!windowed || !viewport || frame.current !== undefined) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      const next = worldsNearViewport(worlds, offsets.current, scrollY.current, viewport);
      setNearby(previous => previous?.worlds === worlds && previous.ids.length === next.length &&
        previous.ids.every((id, i) => id === next[i]) ? previous : { worlds, ids: next });
    });
  }, [windowed, worlds, offsets, scrollY, viewport]);

  useLayoutEffect(() => {
    schedule();
    return () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
      frame.current = undefined;
    };
  }, [schedule]);

  const mounted = useMemo(() => worlds && mountedLearnWorlds(worlds, targetId, selectedId,
    nearby?.worlds === worlds ? nearby?.ids : undefined),
    [worlds, targetId, selectedId, nearby]);
  return { mounted, schedule, windowed };
}
