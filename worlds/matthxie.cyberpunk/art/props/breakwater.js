// Breakwater: one tile of the harbour's rubble mound in the sea, armour stones heaped round a concrete crown wall that runs to
// the neighbouring breakwater tiles. p.v & 15: the sides that join another breakwater tile (N 1, E 2, S 4, W 8); p.v & 16:
// a marker light on the crown. Pivot: the tile's NORTH corner.
import { canvasOf, hash01, ramp, lt, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, view, boxExt } from './_kit.js';

export const name = 'breakwater';
export const frames = 1;
export const emissive = true;
const ROCK = ramp('#4a4658'), CROWN = BODY.concrete, WALL = 8;
export function extent(p, style) { return boxExt(-3, -3, 19, 19, -2, WALL + 4, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = (p && p.v) | 0, m = v & 15, c = canvasOf(...extent(p, style));
  // armour stones: little blocks on a mound, back to front, lower at the rim
  const stones = [];
  for (let i = 0; i < 26; i++) {
    const wx = -1 + hash01(v, i, 1) * 18, wy = -1 + hash01(v, i, 2) * 18;
    const edge = Math.min(wx + 1, wy + 1, 17 - wx, 17 - wy), h = Math.max(1, Math.round(2 + edge * 0.5 + hash01(v, i, 3) * 2));
    stones.push([wx, wy, h, i]);
  }
  stones.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  for (const [wx, wy, h, i] of stones) {
    const k = hash01(v, i, 4), R = k > 0.7 ? ramp(lt(ROCK[2], 0.08)) : ROCK;
    box(c, wx, wy, 1.6, 1.6, 0, h, { top: R[3], l: R[2], r: R[1], deco: (f, a, b, z) => (z === 0 ? dk(R[0], 0.2) : null) });
  }
  // the crown wall from the middle to each joined side (a lone tile: a short stub)
  const arms = [[1, 8, 8, 8, 0], [2, 8, 8, 16, 8], [4, 8, 8, 8, 16], [8, 8, 8, 0, 8]].filter(a => m & a[0]);
  if (!arms.length) box(c, 8, 8, 3, 3, 0, WALL, { top: CROWN[3], l: CROWN[2], r: CROWN[1] });
  for (const [, x0, y0, x1, y1] of arms) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = Math.max(2.6, Math.abs(x1 - x0) / 2 + 0.6), hy = Math.max(2.6, Math.abs(y1 - y0) / 2 + 0.6);
    box(c, cx, cy, hx, hy, 0, WALL, { top: CROWN[3], l: CROWN[2], r: CROWN[1], deco: (f, a, b, z) => (f !== 'top' && z === WALL - 2 ? CROWN[0] : null) });
  }
  c.outline();
  if (v & 16) { const [x, y] = view(8, 8, WALL + 1); (lit ? c.glow : c.set).call(c, x, y, lit ? NEON.amber : dk(NEON.amber, 0.4)); if (lit) c.glow(x, y - 1, NEON.amber, 90); }
  c.flush(g, fx, fy, eg);
}
