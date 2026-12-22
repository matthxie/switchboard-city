// Engine prop art: wagons (a short rake of railway wagons standing on a track, along x). p: { w tiles (the rake's length),
// v: 0 timber box vans, 1 flat wagons each with a container }. Foot = the footprint's north corner (w x 1 tiles).
import { Surf, ramp, h2, V, dimsOf, footExtent, BOX_COLS } from './_yard-kit.js';

export const name = 'wagons';
export const frames = 1;
const IRON = ramp('#34323a'), VAN = [ramp('#8a3e2e'), ramp('#6e5a3c'), ramp('#3f5a6e')], ROOF = ramp('#9c9a94');
export function extent(p) { const [w] = dimsOf(p, 5, 1); return footExtent(w, 1, 0, 20, [2, 2, 2, 2]); }

export function draw(g, p, fx, fy) {
  const [w] = dimsOf(p, 5, 1), v = (p && p.v | 0) & 1, X = w * 16, s = new Surf(extent(p));
  const n = Math.max(1, Math.floor((X - 2) / 34)), len = (X - 2) / n - 3;
  for (let i = 0; i < n; i++) {
    const x0 = 1 + i * (len + 3), x1 = x0 + len, hh = h2(i, v, w);
    s.box(x0 + 1, 4, x1 - 1, 12, 3, 6, IRON);                     // the frame
    for (const wx of [x0 + 5, x1 - 5]) { const [cx, cy] = V(wx, 12, 3); s.ell(cx, cy, 2.2, 2.2, IRON[0]); s.set(cx - 1, cy - 1, IRON[3]); }
    if (i > 0) { const [cx, cy] = V(x0 - 1.5, 8, 5); s.rect(cx - 1, cy, 3, 1, IRON[1]); }
    if (v === 0) {
      const R = VAN[hh % VAN.length];
      s.box(x0, 3, x1, 13, 6, 17, R, (f, x, y, base) => (f === 'l' && (x & 3) === 0 ? R[1] : f === 't' ? null : base));
      s.box(x0 - 0.5, 2.5, x1 + 0.5, 13.5, 17, 18.5, ROOF);
      const mid = (x0 + x1) / 2;                                      // the sliding door
      for (let a = -4; a <= 4; a++) for (let z = 7; z < 16; z++) { const [x, y] = V(mid + a, 13, z); s.set(x, y, Math.abs(a) === 4 || z === 15 ? R[0] : R[1]); }
    } else {
      s.box(x0, 3, x1, 13, 6, 7, IRON);
      const R = BOX_COLS[hh % BOX_COLS.length];
      s.box(x0 + 1, 4, x1 - 1, 12, 7, 16, R, (f, x, y, base) => (f === 'l' && (x & 1) ? R[1] : f === 'r' && (y % 3 === 0) ? R[0] : base));
    }
  }
  s.outline();
  s.blit(g, fx, fy);
}
