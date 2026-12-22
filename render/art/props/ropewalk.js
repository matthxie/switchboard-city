// Engine prop art: ropewalk (a long, low, narrow timber shed, open on its posts, hemp strands stretched down it, a shingle
// roof; the spinning wheel stands in the open +x end). p: { w tiles (default 8), h = 1 }. Foot = the footprint's north
// corner. anchors.wheel: the wheel's hub.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, line, gable, h2 } from './_yard-kit.js';

export const name = 'ropewalk';
export const frames = 1;
const WOOD = ramp('#7a5434'), DARK = ramp('#4a3226'), ROOF = ramp('#8a6a50'), HEMP = ramp('#dcbf7c'), FLOOR = ramp('#9a845e');
const IRON = rgbOf('#2f2a36');
export function extent(p) { const [w] = dimsOf(p, 8, 1); return footExtent(w, 1, 0, 24, [3, 3, 3, 3]); }

export function draw(g, p, fx, fy) {
  const [w] = dimsOf(p, 8, 1), X = w * 16, s = new Surf(extent(p));
  const x0 = 2, x1 = X - 19, ze = 13;
  s.wpoly([[x0, 2, 0], [X - 2, 2, 0], [X - 2, 15, 0], [x0, 15, 0]], (x, y) => (h2(x, y, 3) % 7 === 0 ? FLOOR[1] : FLOOR[2]));
  const posts = [];
  for (let x = x0; x < x1 - 6; x += 15) posts.push(x);
  posts.push(x1 - 2);
  // the far side: a low board wall in shadow and its posts
  s.box(x0, 2, x1, 3, 0, 9, DARK, (f, x, y, base) => (f === 'l' && x % 4 === 0 ? DARK[0] : base));
  for (const x of posts) s.box(x, 2, x + 2, 4, 0, ze, DARK);
  // trestles carrying the strands, then the strands themselves running out to the wheel
  for (let x = x0 + 9; x < x1; x += 15) s.box(x, 6, x + 1, 13, 3, 4, WOOD);
  for (const [y, z] of [[7, 5], [10, 5], [13, 5]]) for (let x = x0 + 2; x <= X - 8; x++) {
    const [vx, vy] = V(x, y, z - (((x - x0) % 15) > 4 && ((x - x0) % 15) < 12 ? 1 : 0));
    s.set(vx, vy, (x + y) % 3 ? HEMP[3] : HEMP[1]);
  }
  // near posts with braces
  for (const x of posts) {
    s.box(x, 13, x + 2, 15, 0, ze, WOOD);
    if (x > x0) line(s, [x, 15, ze - 4], [x - 3, 15, ze], WOOD[1]);
    if (x < x1 - 2) line(s, [x + 2, 15, ze - 4], [x + 5, 15, ze], WOOD[1]);
  }
  s.box(x0, 13, x1, 15, ze - 2, ze, WOOD);
  gable(s, x0, 2, x1, 15, ze, ze + 8, ROOF, WOOD[1]);
  // shingle courses on the front slope: staggered joints
  for (let x = x0 - 2; x <= x1 + 2; x++) for (let k = 0; k < 4; k++) if ((x + k * 3) % 6 === 0) {
    const q = (k + 0.5) / 4, [vx, vy] = V(x, 8.5 + 8.5 * q, ze + 8 - 8 * q);
    s.set(vx, vy, ROOF[1]);
  }
  // the coil of finished rope and the spinning wheel on its frame
  { const [vx, vy] = V(X - 15, 13, 1); s.ell(vx, vy, 4, 2.6, HEMP[1]); s.ell(vx, vy - 1, 3.4, 2.1, HEMP[3]); s.ell(vx, vy - 1, 1.4, 0.9, HEMP[0]); }
  const wx = X - 8, wy = 13, zc = 11, r = 8;
  s.box(wx - 5, wy - 4, wx - 3, wy - 2, 0, zc, DARK);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; line(s, [wx, wy, zc], [wx + r * Math.cos(a), wy, zc + r * Math.sin(a)], WOOD[3]); }
  for (let i = 0; i < 64; i++) {
    const a = i * Math.PI / 32, [vx, vy] = V(wx + r * Math.cos(a), wy, zc + r * Math.sin(a));
    s.set(vx, vy, HEMP[2]); s.set(vx, vy + 1, DARK[2]); s.set(vx + 1, vy, DARK[1]);
  }
  s.box(wx - 1, wy, wx + 1, wy + 2, 0, zc, WOOD);
  { const [vx, vy] = V(wx, wy + 2, zc); s.rect(vx - 1, vy - 1, 2, 2, IRON); }
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w] = dimsOf(p, 8, 1); return { wheel: V(w * 16 - 8, 15, 11).map(Math.round) }; };
