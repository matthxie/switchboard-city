// Engine prop art: track (a floor strip: v0 a wagon road of packed earth with two wheel ruts and edge stones, v1 a
// mine-cart track of timber sleepers and two iron-strapped wooden rails). p: { len tiles, dir 'x' | 'y', v }.
// Foot = the footprint's north corner (len x 1 tiles along dir).
import { Surf, ramp, h2, V, footExtent } from './_yard-kit.js';

export const name = 'track';
export const frames = 1;
const EARTH = ramp('#9a7a54'), STONE = ramp('#a39c8e'), SLEEP = ramp('#8a603c'), BEAM = ramp('#5a3c2a'), IRON = ramp('#6a6878');
const lenOf = p => Math.max(1, (p && p.len | 0) || Math.max(p?.w | 0, p?.h | 0, 1));
const along = p => !(p && p.dir === 'y');
export function extent(p) { const L = lenOf(p); return along(p) ? footExtent(L, 1, 0, 4) : footExtent(1, L, 0, 4); }

export function draw(g, p, fx, fy) {
  const L = lenOf(p) * 16, ax = along(p), v = (p && p.v | 0) & 1, s = new Surf(extent(p));
  const P = (a, b, z) => (ax ? [a, b, z] : [b, a, z]);
  const box = (a0, b0, a1, b1, z0, z1, R) => { const [x0, y0] = P(a0, b0), [x1, y1] = P(a1, b1); s.box(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), z0, z1, R); };
  const dot = (a, b, z, c) => { const [x, y] = V(...P(a, b, z)); s.set(x, y, c); };
  // the packed earth bed, speckled, ragged at the sides
  const [ex0, ey0, ex1, ey1] = extent(p);
  for (let y = ey0; y < ey1; y++) for (let x = ex0; x < ex1; x++) {
    const wx = y + x / 2, wy = y - x / 2, a = ax ? wx : wy, b = ax ? wy : wx;
    const q = h2(Math.floor(a / 3), b > 8 ? 1 : 0, 4) % 3 * 0.6;
    if (a < 0 || a > L || b < 1 + q || b > 15 - q) continue;
    const k = h2(x, y, 2) % 11;
    let c = EARTH[k === 0 ? 3 : k === 1 ? 1 : 2];
    if (v === 0) {
      for (const r of [5, 11]) { if (Math.abs(b - r) < 1.1) c = EARTH[b < r ? 0 : 1]; else if (Math.abs(b - r - 1.8) < 0.7) c = EARTH[3]; }
    }
    s.set(x, y, c);
  }
  if (v === 0) {
    for (const b of [1.5, 14.5]) for (let a = 2; a < L - 1; a += 5) {
      const hh = h2(a, b | 0, 9), j = hh % 3 - 1;
      if ((hh >>> 4) % 5 === 0) continue;
      box(a + j - 1, b - 1, a + j + 1.5, b + 1, 0, 1.5, STONE);
    }
  } else {
    for (let a = 1; a < L - 2; a += 5) box(a, 2.5, a + 2.5, 13.5, 0, 1, SLEEP);
    for (const b of [5, 11]) for (let a = 0; a <= L; a += 0.5) {
      dot(a, b, 2, (a % 10) < 1 ? IRON[4] : IRON[3]);
      dot(a, b + 0.9, 1.5, BEAM[2]);
      dot(a, b + 0.9, 0.5, BEAM[0]);
    }
  }
  s.blit(g, fx, fy);
}
