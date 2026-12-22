// Engine prop art: portalcrane (a steel level-luffing crane on a four-legged portal that straddles the rails: a machinery
// house with its cab, a counterweight, an A-frame and a long lattice jib reaching east over the water). p: { w (default 2) }.
// Foot = the footprint's north corner (w x 1 tiles). anchors.hook: the jib tip.
import { Surf, ramp, rgbOf, V, footExtent, lattice, line, windowOn, GLASS, dimsOf } from './_yard-kit.js';

export const name = 'portalcrane';
export const frames = 1;
const PAINT = ramp('#d9a23a'), DARK = ramp('#3e3c46'), ROOF = ramp('#e4ddd0'), ROPE = rgbOf('#2a2228'), WARN = rgbOf('#c83a2e');
const PZ = 22;
const tipOf = X => [X - 4 + 46, 8, PZ + 46];
export function extent(p) { const [w] = dimsOf(p, 2, 1); return footExtent(w, 1, 0, PZ + 58, [2, 0, 50, 0]); }

export function draw(g, p, fx, fy) {
  const [w] = dimsOf(p, 2, 1), X = w * 16, s = new Surf(extent(p)), TIP = tipOf(X);
  const leg = (x, y) => s.box(x - 1.5, y - 1.5, x + 1.5, y + 1.5, 0, PZ, PAINT);
  leg(3, 3); leg(X - 3, 3); leg(3, 13);
  line(s, [3, 3, 3], [X - 3, 3, PZ - 3], PAINT[1]); line(s, [X - 3, 3, 3], [3, 3, PZ - 3], PAINT[1]);
  leg(X - 3, 13);
  s.box(1.5, 1.5, X - 1.5, 4.5, PZ, PZ + 3, PAINT); s.box(1.5, 11.5, X - 1.5, 14.5, PZ, PZ + 3, PAINT);
  s.box(1.5, 1.5, 4.5, 14.5, PZ, PZ + 3, PAINT); s.box(X - 4.5, 1.5, X - 1.5, 14.5, PZ, PZ + 3, PAINT);
  // the turntable, the counterweight at the back, the machinery house with the cab's window toward the water
  const cx = X / 2;
  s.box(cx - 7, 3, cx + 7, 13, PZ + 3, PZ + 5, DARK);
  s.box(cx - 11, 4, cx - 6, 12, PZ + 5, PZ + 13, DARK);
  s.box(cx - 6, 3, cx + 6, 13, PZ + 5, PZ + 17, PAINT, (f, x, y, base) => (f === 't' ? ROOF[3] : base));
  windowOn(s, 'r', cx - 6, 3, cx + 6, 13, 2, PZ + 10, 5, 4, GLASS, PAINT[3]);
  windowOn(s, 'l', cx - 6, 3, cx + 6, 13, 7, PZ + 10, 4, 4, GLASS, PAINT[3]);
  // the A-frame and the jib with its stay; a warning lamp on the apex
  const apex = [cx - 2, 8, PZ + 30];
  line(s, [cx - 5, 5, PZ + 17], apex, PAINT[0]); line(s, [cx + 1, 11, PZ + 17], apex, PAINT[1]);
  lattice(s, [cx + 5, 8, PZ + 12], TIP, 4, PAINT, 4);
  line(s, apex, TIP, DARK[1]);
  { const [x, y] = V(...apex); s.set(x, y - 1, WARN); }
  const [hx, hy] = V(...TIP);
  for (let k = 1; k < 26; k++) s.set(hx, hy + k, ROPE);
  s.rect(hx - 1, hy + 26, 3, 2, DARK[2]);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w] = dimsOf(p, 2, 1); return { hook: V(...tipOf(w * 16)).map(Math.round) }; };
