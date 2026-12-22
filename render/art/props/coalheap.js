// Engine prop art: coalheap (a heap of coal in a timber-walled bay: fuel for the steam cranes and the tugs). p: { w, h tiles
// (default 3x2) }. Foot = the footprint's north corner.
import { Surf, ramp, h2, V, dimsOf, footExtent } from './_yard-kit.js';

export const name = 'coalheap';
export const frames = 1;
const COAL = ramp('#3a3640'), WOOD = ramp('#6e5038');
export function extent(p) { const [w, h] = dimsOf(p, 3, 2); return footExtent(w, h, 0, 16, [2, 2, 2, 2]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 3, 2), X = w * 16, Y = h * 16, s = new Surf(extent(p));
  s.box(1, 1, X - 1, 3, 0, 7, WOOD, (f, x, y, base) => (f !== 't' && (x % 4 === 0) ? WOOD[1] : base));
  s.box(1, 1, 3, Y - 1, 0, 7, WOOD, (f, x, y, base) => (f !== 't' && (y % 3 === 0) ? WOOD[1] : base));
  const n = Math.max(2, w + h - 1);
  for (let i = 0; i < n; i++) {
    const wx = 8 + (X - 14) * (i + 0.5) / n, wy = Y / 2 + ((i & 1) ? 3 : -3), hgt = 10 + (h2(i, w, h) % 5);
    const [vx, vy] = V(wx, wy), rx = 12 + (h2(i, 3) % 4), ry = hgt;
    s.ell(vx, vy, rx, ry, (x, y, u, v) => {
      if (y > vy + 4) return null;
      const l = -0.55 * u - 0.6 * v, k = h2(x, y, 9) & 15;
      return k === 0 ? COAL[4] : l > 0.35 ? COAL[3] : l > -0.05 ? COAL[2] : l > -0.45 ? COAL[1] : COAL[0];
    });
  }
  s.outline();
  s.blit(g, fx, fy);
}
