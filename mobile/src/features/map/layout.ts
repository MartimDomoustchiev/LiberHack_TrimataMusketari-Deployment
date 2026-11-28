import { LESSONS_PER_STEP } from '../quiz/rules';

export const TRAIL_LEAD = 24;
export type Point = { x: number; y: number };
type Knot = Point & { dx: number };
export type Trail = ReturnType<typeof layoutTrail>;

/** Hermite samples of a sine wave, converted to cubic Béziers with a shared tangent at every node. */
function curve(a: Knot, b: Knot, row: number) {
  const third = Math.min(b.y - a.y, row) / 3;
  return `C ${a.x + a.dx * third / row} ${a.y + third}, ${b.x - b.dx * third / row} ${b.y - third}, ${b.x} ${b.y}`;
}

// Leave thumb space for the start label above the disc and its earned stars below.
export const stopCenter = (row: number) => row / 2 + 8;

/** Put the annotation on the spacious side of the trail and keep the entire Start bubble tappable. */
export function stopLayout(width: number, x: number, row: number, milestone: boolean, active: boolean) {
  const size = milestone ? 82 : active ? 72 : 64;
  const center = stopCenter(row);
  const hitWidth = active ? Math.min(x * 2, (width - x) * 2, Math.max(96, row)) : size;
  const right = x <= width / 2;
  const captionWidth = Math.min(166, (right ? width - x : x) - size / 2 - 36);
  const captionLeft = right ? x + size / 2 + 16 : x - size / 2 - 16 - captionWidth;
  return { size, center, hitWidth, captionWidth, captionLeft };
}

/** Leave enough scenery beyond the destination for even the last current stop to land at 40%. */
export function endSpace(index: number, row: number, viewport: number, count = LESSONS_PER_STEP) {
  if (index < 0) return 0;
  const remaining = (count + 1 - index) * row - stopCenter(row) + 16;
  return Math.max(0, viewport * 0.6 - remaining);
}

export function layoutTrail(width: number, worldIndex: number, row: number, expandedAfter = -1, gap = 0,
  count = LESSONS_PER_STEP) {
  const center = width / 2;
  const amplitude = Math.max(0, Math.min(center - 64, width * 0.24, 112));
  const direction = worldIndex % 2 === 0 ? 1 : -1;
  const turn = Math.PI / 2;
  const points = Array.from({ length: count + 1 }, (_, i): Knot => {
    const phase = i * turn - Math.PI / 6;
    return {
      x: center + direction * amplitude * Math.sin(phase),
      y: TRAIL_LEAD + row * i + stopCenter(row) + (expandedAfter >= 0 && i > expandedAfter ? gap : 0),
      dx: direction * amplitude * turn * Math.cos(phase),
    };
  });
  const height = TRAIL_LEAD + row * points.length + gap + 16;
  const knots = [{ x: center, y: 0, dx: 0 }, ...points, { x: center, y: height, dx: 0 }];
  const segments = knots.slice(1).map((end, i) => curve(knots[i], end, row));
  return { points, knots, segments, height };
}

/** Segment zero leads into the first lesson. The final world's road ends at its medallion. */
export function roadPaint(trail: Trail, solidCount: number, finalWorld: boolean) {
  const count = trail.segments.length - Number(finalWorld);
  const split = Math.max(0, Math.min(count, solidCount));
  function part(start: number, end: number) {
    if (start >= end) return '';
    const from = trail.knots[start];
    return `M ${from.x} ${from.y} ${trail.segments.slice(start, end).join(' ')}`;
  }
  return { solid: part(0, split), dashed: part(split, count) };
}

export function landingOffset(nodeY: number, viewport: number, content: number, bannerHeight: number, row: number) {
  // The start bubble sits above the disc, so clear the top of the row as well as the disc.
  const target = Math.max(viewport * 0.4, bannerHeight + stopCenter(row) + 8);
  return Math.max(0, Math.min(nodeY - target, content - viewport));
}
