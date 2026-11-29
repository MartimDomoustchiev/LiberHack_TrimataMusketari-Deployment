import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';
import { chapterAnchor, type foldLearnMap } from './learn-map';
import { landingOffset, stopCenter, TRAIL_LEAD } from './layout';
import type { Stop } from './model';

/** Work in ScrollView content coordinates. Banner heights and offsets are measured after text wraps. */
export function useMapScroll(current: Stop | null, row: number, viewport: number, pathId: string | undefined,
  chapterLayout?: ReturnType<typeof foldLearnMap>) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef(new Map<string, { y: number; bottom: number }>());
  const banners = useRef(new Map<string, number>());
  const content = useRef(0);
  const scrollY = useRef(0);
  const focused = useRef(false);
  const landed = useRef('');
  const folded = useRef(chapterLayout?.foldedTarget);
  const inspecting = useRef(false);
  const frame = useRef<number | undefined>(undefined);
  const landingFrame = useRef<number | undefined>(undefined);
  const chapterRows = useRef(new Set<string>());
  const hasChapterRows = chapterLayout !== undefined;
  const stepId = current?.stepId;
  const index = current?.index ?? 0;
  const key = `${pathId}/${stepId}/${index}/${viewport}/${row}`;

  const land = useCallback(() => {
    if (!stepId || !viewport || !content.current || !focused.current || landed.current === key) return;
    const chapter = folded.current;
    const origin = offsets.current.get(chapter ?? stepId);
    const banner = chapter ? 0 : banners.current.get(stepId);
    if (!origin || banner === undefined || (!chapter && !banner) || origin.bottom > content.current + 1) return;
    // Changing a milestone in its open card must keep both actions in reach.
    landed.current = key;
    if (inspecting.current) return;
    const node = chapter ? (origin.y + origin.bottom) / 2 : origin.y + TRAIL_LEAD + index * row + stopCenter(row);
    const y = landingOffset(node, viewport, content.current, banner);
    // If the target is near the beginning of a chapter, keep the whole chapter card above its stage.
    let visibleY = y;
    for (const id of chapterRows.current) {
      const row = offsets.current.get(id);
      if (row && row.y < y && y < row.bottom) {
        visibleY = row.y;
        break;
      }
    }
    scroll.current?.scrollTo({ y: visibleY, animated: false });
  }, [stepId, index, key, row, viewport]);

  const scheduleLanding = useCallback(() => {
    if (!hasChapterRows) { land(); return; }
    if (!focused.current || landed.current === key || landingFrame.current !== undefined) return;
    // A chapter change moves every child below it. Read their offsets together after layout.
    landingFrame.current = requestAnimationFrame(() => { landingFrame.current = undefined; land(); });
  }, [hasChapterRows, key, land]);

  useLayoutEffect(() => {
    // Keep the same landing key through a manual fold. On the next focus, the row stands in for its stop.
    folded.current = chapterLayout?.foldedTarget;
    chapterRows.current = new Set(chapterLayout?.chapters.map(chapter => chapterAnchor(chapter.id)));
    if (!chapterLayout) return;
    const worldIds = new Set(chapterLayout.worlds.map(world => world.step.id));
    for (const id of offsets.current.keys()) if (!worldIds.has(id) && !chapterRows.current.has(id)) offsets.current.delete(id);
    for (const id of banners.current.keys()) if (!worldIds.has(id)) banners.current.delete(id);
    scheduleLanding();
  }, [chapterLayout, scheduleLanding]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    scheduleLanding();
    return () => {
      focused.current = false;
      landed.current = '';
      if (landingFrame.current !== undefined) cancelAnimationFrame(landingFrame.current);
      landingFrame.current = undefined;
    };
  }, [scheduleLanding]));
  useEffect(() => () => { if (frame.current !== undefined) cancelAnimationFrame(frame.current); }, []);

  const onOffset = useCallback((id: string, y: number, height: number) => {
    offsets.current.set(id, { y, bottom: y + height });
    scheduleLanding();
  }, [scheduleLanding]);
  const onBanner = useCallback((id: string, height: number) => { banners.current.set(id, height); scheduleLanding(); }, [scheduleLanding]);
  const onSize = useCallback((_: number, height: number) => { content.current = height; scheduleLanding(); }, [scheduleLanding]);
  const onDetails = useCallback((id: string, localTop: number, height: number) => {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      if (!inspecting.current || !focused.current) return;
      const origin = offsets.current.get(id);
      if (origin === undefined) return;
      const top = origin.y + localTop;
      const banner = banners.current.get(id) ?? 0;
      // Reveal the button on small displays. A very long description starts below the pinned banner.
      const upper = top - banner - 12;
      const lower = top + height + 8 - viewport;
      const y = top < scrollY.current + banner ? upper : Math.min(upper, lower);
      if (y > scrollY.current || top < scrollY.current + banner) {
        scroll.current?.scrollTo({ y: Math.max(0, y), animated: false });
      }
    });
  }, [viewport]);
  return { scroll, scrollY, inspecting, offsets, onOffset, onBanner, onSize, onDetails };
}
