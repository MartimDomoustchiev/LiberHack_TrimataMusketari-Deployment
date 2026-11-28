import { describe, expect, it } from 'vitest';
import { endSpace, stopCenter, stopLayout, landingOffset, layoutTrail, roadPaint, TRAIL_LEAD } from '../src/features/map/layout';

describe('lesson trail geometry', () => {
  it.each([280, 320, 390, 430, 768])('keeps seven distinct stops, hit targets and turns within a %ipt world', width => {
    const row = 120;
    const { points, height } = layoutTrail(width, 0, row);
    expect(points).toHaveLength(7);
    expect(points.map(p => Math.sign(p.x - width / 2))).toEqual([-1, 1, 1, -1, -1, 1, 1]);
    points.forEach((point, i) => {
      expect(point.x - 41).toBeGreaterThanOrEqual(20);
      expect(point.x + 41).toBeLessThanOrEqual(width - 20);
      expect(point.y).toBe(TRAIL_LEAD + 8 + row * (i + 0.5));
      expect(point.y + 41).toBeLessThan(height);
    });
    const mirrored = layoutTrail(width, 1, row);
    points.forEach((p, i) => expect(mirrored.points[i].x + p.x).toBeCloseTo(width));
  });

  it('keeps lesson titles and hit areas inside compact and wide viewports with larger text', () => {
    for (const width of [280, 320, 390, 768]) {
      for (const row of [128, 192, 256]) {
        const { points } = layoutTrail(width, 1, row);
        points.forEach(({ x }, i) => {
          const { size, hitWidth, captionWidth, captionLeft } = stopLayout(width, x, row, i === 6, true);
          expect(hitWidth).toBeGreaterThanOrEqual(44);
          expect(x - hitWidth / 2).toBeGreaterThanOrEqual(0);
          expect(x + hitWidth / 2).toBeLessThanOrEqual(width);
          expect(captionLeft).toBeGreaterThanOrEqual(19.99);
          expect(captionLeft + captionWidth).toBeLessThanOrEqual(width - 19.99);
          expect(captionLeft > x + size / 2 || captionLeft + captionWidth < x - size / 2).toBe(true);
        });
      }
    }
  });

  it('gives the last active lesson or milestone enough room to land at 40%', () => {
    const trail = layoutTrail(390, 0, 128);
    for (const i of [4, 5, 6]) {
      const content = trail.height + endSpace(i, 128, 500);
      expect(trail.points[i].y - landingOffset(trail.points[i].y, 500, content, 96, 128)).toBeCloseTo(200);
    }
    expect(endSpace(-1, 128, 500)).toBe(0);
  });

  it('joins the exact same point at a paint change and connects through the chapter boundary', () => {
    const trail = layoutTrail(390, 2, 120);
    const paint = roadPaint(trail, 3, false);
    const { x, y } = trail.points[2];
    expect(paint.solid.endsWith(`${x} ${y}`)).toBe(true);
    expect(paint.dashed.startsWith(`M ${x} ${y} C`)).toBe(true);
    expect(paint.dashed.endsWith(`195 ${trail.height}`)).toBe(true);
    expect(roadPaint(trail, 0, false).solid).toBe('');
    expect(roadPaint(trail, 8, false).dashed).toBe('');
    const end = trail.points[6];
    expect(roadPaint(trail, 8, true).solid.endsWith(`${end.x} ${end.y}`)).toBe(true);
  });

  it('makes room only after the inspected stop, including a tall milestone description', () => {
    const base = layoutTrail(390, 0, 120);
    for (const index of [0, 2, 6]) {
      const open = layoutTrail(390, 0, 120, index, 290);
      expect(open.height).toBe(base.height + 290);
      open.points.forEach((p, i) => {
        expect(p.x).toBe(base.points[i].x);
        expect(p.y - base.points[i].y).toBe(i > index ? 290 : 0);
      });
    }
  });

  it('lands at 40% of the viewport subject to the pinned banner and scroll limits', () => {
    expect(landingOffset(2180, 500, 3600, 96, 128)).toBe(1980);
    expect(landingOffset(84, 500, 3600, 96, 128)).toBe(0);
    expect(landingOffset(3500, 500, 3600, 96, 128)).toBe(3100);
    expect(landingOffset(84, 500, 240, 96, 128)).toBe(0);
  });

  it.each([128, 176])('keeps the active row below a tall sticky banner at row height %i', row => {
    const viewport = 440;
    const banner = 156;
    const nodeY = 2180;
    const rowTop = nodeY - stopCenter(row);
    const offset = landingOffset(nodeY, viewport, 3600, banner, row);
    expect(rowTop - offset).toBeGreaterThan(banner);
    expect(rowTop + row - offset).toBeLessThanOrEqual(viewport);
  });
});
