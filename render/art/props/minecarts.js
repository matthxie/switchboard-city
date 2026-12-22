// Engine prop art: minecarts (a short train of timber tubs with iron bands, coupled by chains, loaded with ore, ingots,
// sacks or crates). p: { w tiles (the train's length), v seed }. Foot = the footprint's north corner (w x 1 tiles).
import { Surf, ramp, h2, V, dimsOf, footExtent, line } from './_yard-kit.js';
import { sack, crate } from './cargolot.js';

export const name = 'minecarts';
export const frames = 1;
const WOOD = ramp('#8e5f3a'), DARK = ramp('#5c3e2a'), IRON = ramp('#4c4a5a');
const ORE = [ramp('#b06a3e'), ramp('#7d8a96'), ramp('#d4a83c'), ramp('#4f9a9a')];
export function extent(p) { const [w] = dimsOf(p, 5, 1); return footExtent(w, 1, 0, 20, [2, 2, 2, 2]); }

export function draw(g, p, fx, fy) {
  const [w] = dimsOf(p, 5, 1), v = p && p.v | 0, X = w * 16, s = new Surf(extent(p));
  const n = Math.max(1, Math.floor(X / 17)), slot = X / n;
  for (let i = 0; i < n; i++) {
    const x0 = i * slot + 2, x1 = x0 + Math.min(13, slot - 4), mid = (x0 + x1) / 2;
    if (i > 0) for (let x = x0 - (slot - (x1 - x0)) - 1, k = 0; x <= x0 + 1; x += 1, k++) { const [a, b] = V(x, 8, 6); s.set(a, b + (k & 1), IRON[k & 1 ? 1 : 3]); }
    const wheels = (y, c) => { for (const x of [x0 + 3, x1 - 3]) { const [a, b] = V(x, y, 4); s.ell(a, b, 2.6, 2.8, IRON[c]); s.set(a - 1, b - 1, IRON[c + 2]); } };
    wheels(3, 0);
    s.box(x0 + 2, 5, x1 - 2, 11, 3, 6, DARK);
    // the tub: narrow at the floor, flaring to the rim
    const lo = [[x0 + 1.5, 4.5, 5], [x1 - 1.5, 4.5, 5], [x1 - 1.5, 11.5, 5], [x0 + 1.5, 11.5, 5]];
    const hi = [[x0 - 0.5, 2.5, 13], [x1 + 0.5, 2.5, 13], [x1 + 0.5, 13.5, 13], [x0 - 0.5, 13.5, 13]];
    s.wpoly([hi[3], hi[2], lo[2], lo[3]], (x, y) => WOOD[2]);
    s.wpoly([hi[2], hi[1], lo[1], lo[2]], WOOD[1]);
    line(s, [x0 + 0.5, 12.5, 9], [x1 - 0.5, 12.5, 9], WOOD[1]); line(s, [x1, 3.5, 9], [x1, 12.5, 9], WOOD[0]);
    for (const k of [0.15, 0.85]) line(s, [x0 + 1.5 + k * (x1 - x0 - 3), 11.5, 5], [x0 - 0.5 + k * (x1 - x0 + 1), 13.5, 13], IRON[2]);
    line(s, [x1 - 1.5, 11.5, 5], [x1 + 0.5, 13.5, 13], IRON[1]);
    s.wpoly(hi, DARK[0]);
    // the load, then the near rim over its foot
    const kind = h2(i, v, w) % 5;
    if (kind === 3) crate(s, x0 + 2, 4.5, x1 - 2, 11.5, 10, 17);
    else if (kind === 4) { sack(s, x0 + 4, 7, 10, 3.4); sack(s, x1 - 4, 9, 10, 3.4); }
    else {
      const R = ORE[(kind + h2(i, v, 7)) % ORE.length];
      for (const [dx, dy, z] of [[3, 5, 13], [8, 4, 13], [5, 6, 15], [10, 7, 14], [3, 10, 13], [8, 10, 14], [6, 8, 16], [10, 11, 13]]) {
        const [a, b] = V(x0 + Math.min(dx, x1 - x0 - 2), dy, z);
        // a faceted lump: lit crown, dark underside
        s.poly([[a - 3, b], [a - 1, b - 3], [a + 2, b - 2], [a + 3, b + 1], [a, b + 2]], (x, y) => (y < b - 1 ? R[x < a ? 4 : 3] : x < a ? R[2] : R[1]));
        s.set(a + 1, b + 1, R[0]); s.set(a + 2, b, R[0]);
      }
    }
    line(s, hi[3], hi[2], IRON[4]); line(s, hi[2], hi[1], IRON[3]); line(s, [x0 - 0.5, 13.5, 12], [x1 + 0.5, 13.5, 12], IRON[2]);
    wheels(13, 1);
  }
  s.outline();
  s.blit(g, fx, fy);
}
