import type { LearnWorld } from './learn-map';

export const MAX_FULL_WORLDS = 8;
export type WorldOffsets = ReadonlyMap<string, { y: number; bottom: number }>;

export function worldsNearViewport(worlds: readonly LearnWorld[], offsets: WorldOffsets, y: number, height: number) {
  const center = y + height / 2;
  return worlds.flatMap(({ step }) => {
    const bounds = offsets.get(step.id);
    if (!bounds || bounds.bottom < y - height || bounds.y > y + height * 2) return [];
    const distance = Math.max(bounds.y - center, center - bounds.bottom, 0);
    return [{ id: step.id, distance }];
  }).sort((a, b) => a.distance - b.distance).slice(0, MAX_FULL_WORLDS).map(world => world.id);
}

// Keep the destination and any open callout mounted during a fling. Offscreen trails reserve their
// original height so the sticky banners and the ScrollView's measured offsets still work.
export function mountedLearnWorlds(worlds: readonly LearnWorld[], targetId: string | undefined,
  selectedId: string | undefined, nearby: readonly string[] | undefined) {
  const open = new Set(worlds.map(world => world.step.id));
  if (worlds.length <= MAX_FULL_WORLDS) return open;

  // The first layout pass has no viewport measurements yet.
  const anchorIndex = worlds.findIndex(world => world.step.id === targetId);
  const start = Math.max(0, anchorIndex - 1);
  const candidates = nearby ?? worlds.slice(start, start + 3).map(world => world.step.id);
  const mounted = new Set<string>();
  for (const id of [targetId, selectedId, ...candidates]) {
    if (id !== undefined && open.has(id)) mounted.add(id);
    if (mounted.size === MAX_FULL_WORLDS) break;
  }
  return mounted;
}
