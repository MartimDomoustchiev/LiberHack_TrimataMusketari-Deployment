import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';
import { landingOffset, stopCenter, TRAIL_LEAD } from './layout';
import type { Stop } from './model';

/** Work in ScrollView content coordinates. Banner heights and offsets are measured after text wraps. */
export function useMapScroll(current: Stop | null, row: number, viewport: number, pathId: string | undefined,
  stickyBanners: boolean) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, { y: number; bottom: number }>());
  const banners = useRef(new Map<string, number>());
  const content = useRef(0);
  const scrollYRef = useRef(0);
  const focused = useRef(false);
  const landed = useRef('');
  const inspectingRef = useRef(false);
  const frame = useRef<number | undefined>(undefined);
  const stepId = current?.stepId;
  const index = current?.index ?? 0;
  const key = `${pathId}/${stepId}/${index}/${viewport}/${row}/${stickyBanners}`;

  const land = useCallback(() => {
    if (!stepId || !viewport || !content.current || !focused.current || landed.current === key) return;
    const origin = offsets.current.get(stepId);
    const banner = stickyBanners ? banners.current.get(stepId) : 0;
    if (!origin || banner === undefined || origin.bottom > content.current + 1) return;
    // Changing a milestone in its open card must keep both actions in reach.
    landed.current = key;
    if (inspectingRef.current) return;
    const node = origin.y + TRAIL_LEAD + index * row + stopCenter(row);
    scroll.current?.scrollTo({ y: landingOffset(node, viewport, content.current, banner, row), animated: false });
  }, [stepId, index, key, row, stickyBanners, viewport]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    land();
    return () => { focused.current = false; landed.current = ''; };
  }, [land]));
  useEffect(() => () => { if (frame.current !== undefined) cancelAnimationFrame(frame.current); }, []);

  const onOffset = useCallback((id: string, y: number, height: number) => {
    offsets.current.set(id, { y, bottom: y + height });
    land();
  }, [land]);
  const onBanner = useCallback((id: string, height: number) => { banners.current.set(id, height); land(); }, [land]);
  const onSize = useCallback((_: number, height: number) => { content.current = height; land(); }, [land]);
  const onDetails = useCallback((id: string, localTop: number, height: number) => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      if (!inspectingRef.current || !focused.current) return;
      const origin = offsets.current.get(id);
      if (origin === undefined) return;
      const top = origin.y + localTop;
      const banner = stickyBanners ? banners.current.get(id) ?? 0 : 0;
      // Reveal the button on small displays. A very long description starts below the pinned banner.
      const upper = top - banner - 12;
      const lower = top + height + 8 - viewport;
      const y = top < scrollYRef.current + banner ? upper : Math.min(upper, lower);
      if (y > scrollYRef.current || top < scrollYRef.current + banner) {
        scroll.current?.scrollTo({ y: Math.max(0, y), animated: false });
      }
    });
  }, [stickyBanners, viewport]);
  return { scroll, scrollYRef, inspectingRef, onOffset, onBanner, onSize, onDetails };
}
