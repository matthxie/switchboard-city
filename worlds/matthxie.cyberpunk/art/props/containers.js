// Shipping containers: up to two stacks side by side on one tile, 1-3 high (p.v), corrugated sides and a neon-stencilled code.
// Pivot: the tile centre, like seawall.js. p: { v, x?, y? }.
import { canvasOf, hash01, ramp, lt } from '../px.js';
import { NEON_LIST } from '../palette.js';
import { box, shadow, neonCell, boxExt, vOf } from './_kit.js';

export const name = 'containers';
export const frames = 1;
export const emissive = true;
export const LEVEL = 5;
const COLS = ['#a8503c', '#3f7284', '#b8923a', '#4a7a58', '#8a6a48', '#6a5a8c', '#b86a30', '#5a6a9a'].map(ramp);
export function extent(p, style) { return boxExt(-8, -8, 8, 8, -1, LEVEL * 3 + 1, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), c = canvasOf(...extent(p, style)), seed = [v, (p && p.x) | 0, (p && p.y) | 0];
  shadow(c, 0, 2, 13, 6, 55);
  for (const [i, by] of [[0, -4], [1, 4]]) {
    const n = i === 0 ? 1 + (v % 3) : 1 + Math.floor(hash01(...seed, 5) * 3 * (hash01(...seed, 9) > 0.25 ? 1 : 0.34));
    for (let k = 0; k < n; k++) {
      const R = COLS[Math.floor(hash01(...seed, i, k) * COLS.length)], neon = NEON_LIST[Math.floor(hash01(...seed, i, k, 3) * NEON_LIST.length)];
      const z0 = k * LEVEL, shift = (hash01(...seed, i, k, 7) - 0.5) * 2;
      box(c, shift, by, 7, 3.2, z0, z0 + LEVEL, {
        top: R[3], l: R[2], r: R[1],
        deco: (f, a, b, z) => {
          const zz = z - z0;
          if (f === 'top') return Math.abs(b) < 0.4 || Math.floor(a + 20) % 5 === 0 ? R[2] : null;
          if (zz === 0) return R[0];
          if (f === 'r') return zz === 2 && Math.abs(b) < 0.6 ? R[0] : Math.floor(b + 4) % 2 === 0 ? null : R[3 - 1];   // door end: vertical bars
          if (zz === 2 && a > -4 && a < 3.5 && hash01(...seed, i, k, Math.floor(a)) > 0.3) return neonCell(lit, neon);   // stencilled code
          if (zz === 3 && a > -3 && a < 0) return neonCell(lit, neon, 150);
          return Math.floor(a + 20) % 2 === 0 ? lt(R[2], 0.1) : R[1];            // corrugation
        },
      });
    }
  }
  c.outline();
  c.flush(g, fx, fy, eg);
}
