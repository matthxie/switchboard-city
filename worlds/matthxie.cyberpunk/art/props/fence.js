// The terminal's security fence: posts and mesh with a lit top wire, p.len tiles along p.dir ('x' or 'y'), on the middle
// line of its tiles. Pivot: the footprint's NORTH corner.
import { canvasOf, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { view, bar, boxExt } from './_kit.js';

export const name = 'fence';
export const frames = 1;
export const emissive = true;
const H = 11, S = BODY.steel;
const lenOf = p => Math.max(1, ((p && p.len) | 0) || Math.max((p && p.w) | 0, (p && p.h) | 0, 1));
export function extent(p, style) { const L = lenOf(p) * 16; return (p && p.dir) === 'y' ? boxExt(0, 0, 16, L, -1, H + 2, 2) : boxExt(0, 0, L, 16, -1, H + 2, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const L = lenOf(p) * 16, alongX = (p && p.dir) !== 'y', c = canvasOf(...extent(p, style));
  const w = (a, z) => (alongX ? [a, 8, z] : [8, a, z]);
  for (let a = 0; a <= L; a += 1) for (let z = 1; z < H; z++) if ((a + z) % 3 === 0) { const [x, y] = view(...w(a, z)); c.set(x, y, dk(S[3], 0.1), 150); }
  for (let a = 1; a < L; a += 8) bar(c, w(a, 0), w(a, H), 1, [S[3]]);
  bar(c, w(0, H), w(L, H), 1, [S[4]]); bar(c, w(0, 1), w(L, 1), 1, [S[2]]);
  for (let a = 4; a < L; a += 8) { const [x, y] = view(...w(a, H + 1)); (lit ? c.glow : c.set).call(c, x, y, lit ? NEON.magenta : dk(NEON.magenta, 0.4), lit ? 220 : 255); }
  c.flush(g, fx, fy, eg);
}
