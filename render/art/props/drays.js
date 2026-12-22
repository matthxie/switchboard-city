// Engine prop art: drays (one or two horse-drawn wagons parked along x, shafts resting empty: a covered wagon with a canvas
// tilt and an open dray loaded with casks). p: { w tiles (the row's length), v }. Foot = the footprint's north corner (w x 1).
import { Surf, ramp, h2, V, dimsOf, footExtent, line } from './_yard-kit.js';
import { keg, sack, crate, OAK, CLOTH } from './cargolot.js';

export const name = 'drays';
export const frames = 1;
const WOOD = ramp('#a06c40'), DARK = ramp('#5c3e2a'), IRON = ramp('#45414e'), CANVAS = ramp('#d9cba6');
const TRIM = [ramp('#b0473a'), ramp('#3f6e9e'), ramp('#4f8a5b')];
export function extent(p) { const [w] = dimsOf(p, 5, 1); return footExtent(w, 1, 0, 24, [2, 2, 2, 2]); }

/** A spoked wheel standing in the x-z plane at y. */
function wheel(s, x, y, r, front) {
  const pt = (a, k) => V(x + Math.cos(a) * r * k, y, r + Math.sin(a) * r * k);
  const ring = k => Array.from({ length: 24 }, (_, i) => pt(i * Math.PI / 12, k));
  if (front) for (let i = 0; i < 6; i++) line(s, [x, y, r], [x + Math.cos(i * Math.PI / 3) * r * 0.8, y, r + Math.sin(i * Math.PI / 3) * r * 0.8], WOOD[3]);
  const outer = ring(1), inner = ring(0.74);
  for (let i = 0; i < 24; i++) s.poly([outer[i], outer[(i + 1) % 24], inner[(i + 1) % 24], inner[i]], front ? DARK[i > 4 && i < 14 ? 2 : 1] : DARK[0]);
  const [hx, hy] = V(x, y, r); s.rect(hx - 1, hy - 1, 2, 3, IRON[front ? 3 : 1]);
}

export function draw(g, p, fx, fy) {
  const [w] = dimsOf(p, 5, 1), v = p && p.v | 0, X = w * 16, s = new Surf(extent(p));
  const n = Math.max(1, Math.floor(X / 40)), slot = (X - 2) / n;
  for (let i = 0; i < n; i++) {
    const x0 = 1 + i * slot, x1 = x0 + Math.min(36, slot - 9), T = TRIM[h2(i, v, w) % TRIM.length], covered = (i + v) % 2 === 0;
    const shaft = y => { line(s, [x1, y, 6], [x1 + 9, y, 1], DARK[2]); line(s, [x1, y, 7], [x1 + 9, y, 2], WOOD[3]); };
    shaft(5);
    for (const wx of [x0 + 6, x1 - 5]) wheel(s, wx, 3, 5, false);
    s.box(x0, 4, x1, 12, 5, 7, DARK);
    s.box(x0, 3, x1, 13, 7, 10, WOOD, (f, x, y, base) => (f === 'l' && x % 5 === 0 ? WOOD[1] : base));
    line(s, [x0, 13, 10], [x1, 13, 10], T[3]); line(s, [x1, 3, 10], [x1, 13, 10], T[2]);
    if (covered) {
      const a0 = x0 + 1, a1 = x1 - 3, N = 14;
      const pt = (x, a) => [x, 8 - Math.cos(a) * 5.5, 10 + Math.sin(a) * 11];
      for (let k = 0; k < N; k++) {
        const a = k * Math.PI / N, b = (k + 1) * Math.PI / N, m = (a + b) / 2;
        const l = -0.75 * Math.cos(m) + 0.66 * Math.sin(m);        // +y (m near pi) faces the light
        const t = l > 0.85 ? 4 : l > 0.55 ? 3 : l > 0.1 ? 2 : 1;
        s.wpoly([pt(a0, a), pt(a1, a), pt(a1, b), pt(a0, b)], CANVAS[t]);
      }
      for (const x of [a0, (a0 + a1) / 2, a1]) for (let k = 0; k < N; k++) line(s, pt(x, k * Math.PI / N), pt(x, (k + 1) * Math.PI / N), CANVAS[k > N / 2 ? 2 : 0]);
      s.wpoly(Array.from({ length: N + 1 }, (_, k) => pt(a1 + 0.2, k * Math.PI / N)), CANVAS[1]);
      s.wpoly(Array.from({ length: N + 1 }, (_, k) => { const q = pt(a1 + 0.4, k * Math.PI / N); return [q[0], 8 + (q[1] - 8) * 0.65, 10 + (q[2] - 10) * 0.72]; }), DARK[0]);
      keg(s, a1 - 1, 9, 9, 2.6, 6);
    } else {
      const len = x1 - x0;
      keg(s, x0 + 5, 7, 10, 3.6, 9); keg(s, x0 + 13, 8, 10, 3.6, 9);
      if (len > 24) crate(s, x0 + 18, 4, x0 + 26, 12, 10, 17);
      sack(s, x1 - 4, 8, 10, 3.6);
      if (len > 30) sack(s, x0 + 22, 8, 17, 3, CLOTH[h2(i, v, 2) % CLOTH.length]);
      for (const x of [x0, x0 + len / 2, x1]) line(s, [x, 13, 10], [x, 13, 14], DARK[2]);
      line(s, [x0, 13, 13], [x1, 13, 13], WOOD[2]);
    }
    for (const wx of [x0 + 6, x1 - 5]) wheel(s, wx, 14, wx > x0 + 6 ? 5.5 : 6, true);
    shaft(12);
  }
  s.outline();
  s.blit(g, fx, fy);
}
