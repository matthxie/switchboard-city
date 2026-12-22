// Engine prop art: rails (a railway track on a ballast bed: sleepers and two steel rails). p: { len tiles, dir 'x' | 'y' }.
// Foot = the footprint's north corner (len x 1 tiles along dir).
import { Surf, ramp, rgbOf, V, footExtent } from './_yard-kit.js';

export const name = 'rails';
export const frames = 1;
const BAL = ramp('#857e74'), SLEEP = ramp('#5a4232'), STEEL = rgbOf('#cfd3d8'), STEEL_D = rgbOf('#5d6068');
const lenOf = p => Math.max(1, (p && p.len | 0) || Math.max(p?.w | 0, p?.h | 0, 1));
const along = p => !(p && p.dir === 'y');
export function extent(p) { const L = lenOf(p); return along(p) ? footExtent(L, 1, 0, 4) : footExtent(1, L, 0, 4); }

export function draw(g, p, fx, fy) {
  const L = lenOf(p) * 16, ax = along(p), s = new Surf(extent(p));
  const P = (a, b, z) => (ax ? [a, b, z] : [b, a, z]);
  const box = (a0, b0, a1, b1, z0, z1, R) => { const [x0, y0] = P(a0, b0), [x1, y1] = P(a1, b1); s.box(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1), z0, z1, R); };
  box(0, 1, L, 15, 0, 1.5, BAL);
  for (let a = 1; a < L - 1; a += 4) box(a, 2.5, a + 2, 13.5, 1.5, 2.5, SLEEP);
  for (const b of [5, 11]) for (let a = 0; a <= L; a += 0.5) {
    const [x, y] = V(...P(a, b, 3.5)); s.set(x, y, STEEL);
    const [x2, y2] = V(...P(a, b + 0.8, 2.5)); s.set(x2, y2, STEEL_D);
  }
  s.blit(g, fx, fy);
}
