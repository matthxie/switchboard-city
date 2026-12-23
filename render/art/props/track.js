// Engine prop art: track (a floor strip: a cobbled cart lane, staggered cobbles in packed earth with edge stones).
// p: { len tiles, dir 'x' | 'y' }. Foot = the footprint's north corner (len x 1 tiles along dir).
import { Surf, ramp, h2, V, footExtent } from './_yard-kit.js';

export const name = 'track';
export const frames = 1;
const EARTH = ramp('#9a7a54'), STONE = ramp('#a39c8e'), COBBLE = ramp('#958975');
const CELL = 4;
const lenOf = p => Math.max(1, (p && p.len | 0) || Math.max(p?.w | 0, p?.h | 0, 1));
const along = p => !(p && p.dir === 'y');
export function extent(p) { const L = lenOf(p); return along(p) ? footExtent(L, 1, 0, 4) : footExtent(1, L, 0, 4); }

/** The cobble under (a, b): the nearest of the jittered stone centres, and how far the joint to the next one is. */
function cobble(a, b) {
  let d0 = Infinity, d1 = Infinity, id = 0, da = 0, db = 0;
  const ci = Math.floor(a / CELL);
  for (let i = ci - 1; i <= ci + 1; i++) {
    const shift = (i & 1) * CELL / 2, cj = Math.floor((b - shift) / CELL);   // every other column half a stone over
    for (let j = cj - 1; j <= cj + 1; j++) {
      const h = h2(i, j, 5), x = i * CELL + 1 + (h & 3) * 0.7, y = j * CELL + shift + 1 + (h >>> 2 & 3) * 0.7;
      const d = Math.hypot(a - x, b - y);
      if (d < d0) { d1 = d0; d0 = d; id = h; da = a - x; db = b - y; }
      else if (d < d1) d1 = d;
    }
  }
  return { joint: d1 - d0 < 0.8, id, lit: da + db };
}

export function draw(g, p, fx, fy) {
  const L = lenOf(p) * 16, ax = along(p), s = new Surf(extent(p));
  const P = (a, b, z) => (ax ? [a, b, z] : [b, a, z]);
  const box = (a0, b0, a1, b1, z0, z1, R) => { const [x0, y0] = P(a0, b0), [x1, y1] = P(a1, b1); s.box(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), z0, z1, R); };
  // the cobbles in their earth bed, ragged at the sides
  const [ex0, ey0, ex1, ey1] = extent(p);
  for (let y = ey0; y < ey1; y++) for (let x = ex0; x < ex1; x++) {
    const wx = y + x / 2, wy = y - x / 2, a = ax ? wx : wy, b = ax ? wy : wx;
    const q = h2(Math.floor(a / 3), b > 8 ? 1 : 0, 4) % 3 * 0.6;
    if (a < 0 || a > L || b < 1 + q || b > 15 - q) continue;
    const k = cobble(a, b);
    s.set(x, y, k.joint ? EARTH[1] : COBBLE[Math.max(1, Math.min(4, 2 + (k.id >>> 4) % 2 + (k.lit < -1 ? 1 : k.lit > 1.2 ? -1 : 0)))]);
  }
  for (const b of [1.5, 14.5]) for (let a = 2; a < L - 1; a += 5) {
    const hh = h2(a, b | 0, 9), j = hh % 3 - 1;
    if ((hh >>> 4) % 5 === 0) continue;
    box(a + j - 1, b - 1, a + j + 1.5, b + 1, 0, 1.5, STONE);
  }
  s.blit(g, fx, fy);
}
