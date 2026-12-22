// Engine prop art: sawpit (a timber-rimmed pit, a log on trestles over it with a two-man pit saw standing in the cut,
// sawdust, sawn boards, a small lean-to roof on the far side). p: { w, h tiles (default 2x2) }. Foot = the footprint's
// north corner. anchors.saw: the saw's top handle.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, line, h2 } from './_yard-kit.js';

export const name = 'sawpit';
export const frames = 1;
const WOOD = ramp('#7a5434'), BARK = ramp('#74503a'), SAWN = ramp('#dcb277'), EARTH = ramp('#7c6246'), ROOF = ramp('#8c4a38');
const DUST = ramp('#e2c184'), PIT = rgbOf('#241a26'), PIT2 = rgbOf('#3b2a2c'), IRON = rgbOf('#c9d2dc'), IRON2 = rgbOf('#77839a');
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, 30, [3, 3, 3, 3]); }

const place = (w, h) => { const X = w * 16, Y = h * 16, cx = X / 2 + 3; return { X, Y, cx, ys: Y * 0.56 }; };

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), { X, Y, cx, ys } = place(w, h), s = new Surf(extent(p));
  // the pit: dug earth, the far wall showing inside, a timber rim
  const q = (a, b, c, d, col, z = 0) => s.wpoly([[a, c, z], [b, c, z], [b, d, z], [a, d, z]], col);
  q(cx - 10, cx + 10, 2, Y - 2, (x, y) => (h2(x, y, 5) % 6 === 0 ? EARTH[1] : EARTH[2]));
  q(cx - 7, cx + 7, 5, Y - 5, PIT);
  s.wpoly([[cx - 7, 5, 0], [cx - 7, Y - 5, 0], [cx - 7, Y - 5, -5], [cx - 7, 5, -5]], PIT2);
  s.box(cx - 9, 4, cx - 7, Y - 4, 0, 2, WOOD);
  s.box(cx - 7, 4, cx + 7, 6, 0, 2, WOOD);
  // the lean-to on the far side: two posts, a sloping tiled roof
  const post = y => s.box(1, y, 3, y + 2, 0, 22, WOOD);
  post(2); post(Y - 9);
  s.wpoly([[0, 0, 24], [11, 0, 18], [11, Y - 5, 18], [0, Y - 5, 24]], (x, y) => (y % 3 === 0 ? ROOF[1] : ROOF[2]));
  line(s, [11, 0, 18], [11, Y - 5, 18], ROOF[0]);
  line(s, [0, Y - 5, 24], [11, Y - 5, 18], ROOF[3]);
  // trestle, the log on it, the near trestle
  const trestle = y => {
    s.box(cx - 10, y, cx + 10, y + 3, 7, 9, WOOD);
    for (const x of [cx - 10, cx + 8]) s.box(x, y, x + 2, y + 2, 0, 7, WOOD);
  };
  trestle(6); trestle(Y - 9);
  s.box(cx - 4, 2, cx + 4, Y - 2, 9, 15, BARK, (f, x, y, base) => (h2(x >> 1, y, 9) % 6 === 0 ? BARK[1] : base));
  // the squared top face and the sawn end
  q(cx - 3, cx + 3, 2, Y - 2, SAWN[2], 15);
  s.wpoly([[cx - 3, Y - 2, 14], [cx + 3, Y - 2, 14], [cx + 3, Y - 2, 10], [cx - 3, Y - 2, 10]], SAWN[3]);
  { const [vx, vy] = V(cx, Y - 2, 12); s.rect(vx - 1, vy, 2, 1, WOOD[2]); }
  line(s, [cx, ys, 15], [cx, Y - 2, 15], WOOD[0]);
  line(s, [cx, Y - 2, 15], [cx, Y - 2, 11], WOOD[0]);
  // the pit saw: a long tapering blade in the cut, teeth to the fore, a cross handle above and one below
  const blade = (z0, z1) => {
    for (let z = z0; z <= z1; z++) {
      const [vx, vy] = V(cx + 4, ys, z), wide = z > 20 ? 4 : 3;
      for (let i = 0; i < wide; i++) s.set(vx - i, vy, i === 0 ? IRON2 : IRON);
      if (z & 1) s.set(vx - wide, vy, IRON2);
    }
  };
  blade(2, 8); blade(15, 26);
  for (const z of [27, 3]) { const [vx, vy] = V(cx + 4, ys, z); s.rect(vx - 6, vy - 1, 10, 2, WOOD[3]); s.rect(vx - 6, vy - 2, 2, 4, WOOD[1]); s.rect(vx + 3, vy - 2, 2, 4, WOOD[1]); }
  // sawdust heap and two sawn boards
  { const [vx, vy] = V(cx + 8, ys + 2, 0); s.ell(vx, vy, 5, 3, (x, y, u, v) => (v < -0.2 && u < 0.3 ? DUST[3] : h2(x, y, 2) % 4 ? DUST[2] : DUST[1])); }
  for (let i = 0; i < 9; i++) { const [vx, vy] = V(cx + 4 + h2(i, 1, 4) % 9, ys - 6 + h2(i, 2, 4) % 18, 0); s.set(vx, vy, DUST[3]); }
  s.box(X - 6, 2, X - 3, Y - 8, 0, 2, SAWN);
  s.box(X - 3, 5, X, Y - 5, 0, 2, SAWN);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w, h] = dimsOf(p, 2, 2), P = place(w, h); return { saw: V(P.cx + 4, P.ys, 27).map(Math.round) }; };
