import { createRng, randRange } from './rng.mjs';

function cubicPoint(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

/**
 * Pure-vector dry-brush ink sweep (30-60 parallel strokes along a cubic Bezier spine,
 * seeded dasharrays, 4-16% opacity, plus 10-25 seeded splatter dots near the sweep end).
 */
export function dryBrushSweep({
  seed = 'narayan-nkj',
  p0,
  p1,
  p2,
  p3,
  color = '#ECE8E1',
  strokeCount = 44,
  spread = 36,
  splatterCount = 18,
  minOpacity = 0.04,
  maxOpacity = 0.16,
} = {}) {
  const rng = createRng(seed);
  const parts = [];
  const count = Math.max(30, Math.min(60, strokeCount));

  for (let i = 0; i < count; i++) {
    const tBias = i / (count - 1) - 0.5;
    const baseOffset = tBias * spread;
    const dy0 = baseOffset + randRange(rng, -5, 5);
    const dy1 = baseOffset * randRange(rng, 0.7, 1.25) + randRange(rng, -8, 8);
    const dy2 = baseOffset * randRange(rng, 0.75, 1.2) + randRange(rng, -8, 8);
    const dy3 = baseOffset * randRange(rng, 0.5, 1.1) + randRange(rng, -6, 6);
    const dxEnd = randRange(rng, -24, 24);

    const sw = randRange(rng, 1.0, 4.0);
    const op = randRange(rng, minOpacity, maxOpacity);
    const dashA = Math.round(randRange(rng, 45, 220));
    const dashB = Math.round(randRange(rng, 4, 28));
    const dashC = Math.round(randRange(rng, 25, 140));
    const dashD = Math.round(randRange(rng, 3, 18));

    const d = [
      `M ${(p0.x + randRange(rng, -12, 12)).toFixed(1)} ${(p0.y + dy0).toFixed(1)}`,
      `C ${(p1.x).toFixed(1)} ${(p1.y + dy1).toFixed(1)},`,
      `${(p2.x).toFixed(1)} ${(p2.y + dy2).toFixed(1)},`,
      `${(p3.x + dxEnd).toFixed(1)} ${(p3.y + dy3).toFixed(1)}`,
    ].join(' ');

    parts.push(
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw.toFixed(2)}" stroke-opacity="${op.toFixed(3)}" stroke-linecap="round" stroke-dasharray="${dashA} ${dashB} ${dashC} ${dashD}"/>`,
    );
  }

  const drops = Math.max(10, Math.min(25, splatterCount));
  for (let i = 0; i < drops; i++) {
    const along = randRange(rng, 0.58, 1.02);
    const pt = cubicPoint(p0, p1, p2, p3, Math.min(1, along));
    const sx = pt.x + randRange(rng, -38, 48);
    const sy = pt.y + randRange(rng, -spread * 0.9, spread * 0.9);
    const r = randRange(rng, 1.0, 5.0);
    const op = randRange(rng, minOpacity + 0.02, maxOpacity);
    parts.push(
      `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r.toFixed(2)}" fill="${color}" fill-opacity="${op.toFixed(3)}"/>`,
    );
  }

  return `<g>${parts.join('')}</g>`;
}
