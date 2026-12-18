// Drone/VTOL pad: a raised square concrete deck (2x2 tiles) on short legs, a painted ring with an H, glowing corner lights,
// hazard-striped edges, and one parked quad-drone when p.v is odd. Pivot: the footprint's NORTH corner (like pad.js).
import { canvasOf, lt, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, view, vOf, neonCell, boxExt } from './_kit.js';

export const name = 'vtol';
export const frames = 1;
export const emissive = true;
const Z0 = 6, Z1 = 9, N = 32, YEL = [232, 190, 52], BLK = [30, 28, 40], PAINT = [226, 228, 240];
export function extent(p, style) { return boxExt(0, 0, N, N, -1, Z1 + 8, 4); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const R = BODY.concrete, S = BODY.steel, c = canvasOf(...extent(p, style)), ring = neonCell(lit, NEON.cyan), lamp = lit ? { col: NEON.white, glow: true } : { col: [200, 204, 220] };
  shadow(c, 0, 17, 22, 9, 60);
  for (const [x, y] of [[4, 4], [28, 4], [4, 28], [28, 28]]) box(c, x, y, 2, 2, 0, Z0, solid(S));
  box(c, 16, 16, 16, 16, Z0, Z1, {
    ...solid(R), deco: (f, a, b, z, col, xo, yo) => {
      const wx = a + 16, wy = b + 16;
      if (f !== 'top') return z === Z1 - 1 ? ((Math.floor(f === 'l' ? wx : wy) >> 1) & 1 ? YEL : BLK) : z === Z0 ? R[0] : null;
      const e = Math.min(wx, N - wx, wy, N - wy), r = Math.hypot(wx - 16, wy - 16);
      if (e < 2.2) return Math.floor((wx + wy) / 3) % 2 ? YEL : BLK;                 // hazard border
      for (const [cx, cy] of [[5, 5], [27, 5], [5, 27], [27, 27]]) if (Math.hypot(wx - cx, wy - cy) < 1.6) return lamp;   // corner lights
      if (r > 9 && r < 10.6) return ring;
      const u = wx - 16, w = wy - 16;                                                  // H, bars along y
      if (Math.abs(w) <= 5 && (Math.abs(Math.abs(u) - 3.5) < 1.1 || (Math.abs(u) < 3 && Math.abs(w) < 1.1))) return PAINT;
      return (Math.floor(wx) % 16 === 0 || Math.floor(wy) % 16 === 0) ? R[1] : null;
    },
  });
  if (vOf(p) & 1) {                                                                     // parked quad-drone
    const D = dk(S[1], 0.2), [cx, cy] = [23, 9], z = Z1;
    for (const [dx, dy] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) {
      const [x, y] = view(cx + dx, cy + dy, z + 1); c.rect(x - 2, y, 5, 1, D); c.rect(x - 1, y - 1, 3, 1, S[3]); c.set(x, y + 1, S[0]);
    }
    box(c, cx, cy, 2.6, 2.6, z, z + 3, { top: S[4], l: S[2], r: S[1], deco: (f, a, b, zz) => (f !== 'top' && zz === z + 1 ? neonCell(lit, NEON.mint) : null) });
  }
  c.outline();
  c.flush(g, fx, fy, eg);
}
