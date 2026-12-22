// Engine prop art: goodsheap (a loose heap of goods tumbled together: casks, sacks, crates and a tied-down tarp).
// p: { w, h tiles (default 3x2) }. Foot = the footprint's north corner.
import { Surf, ramp, V, dimsOf, footExtent, line } from './_yard-kit.js';
import { crate, bale, keg, sack, CLOTH, OAK, PALE, SACKING, ROPE } from './cargolot.js';

export const name = 'goodsheap';
export const frames = 1;
const TARP = ramp('#5f7d78'), GRAIN = ramp('#d9b44e');
export function extent(p) { const [w, h] = dimsOf(p, 3, 2); return footExtent(w, h, 0, 18, [2, 2, 2, 2]); }

/** A tarp thrown over a low stack in x0..x1, y0..y1, z px high. */
function tarp(s, x0, y0, x1, y1, z) {
  const i = 3, a = [x0 + i, y0 + i, z], b = [x1 - i, y0 + i, z - 1], c = [x1 - i, y1 - i, z], d = [x0 + i, y1 - i, z - 1];
  const A = [x0, y0, 0], B = [x1, y0, 0], C = [x1, y1, 0], D = [x0, y1, 0];
  s.wpoly([A, B, b, a], TARP[2]); s.wpoly([A, a, d, D], TARP[3]);
  s.wpoly([D, d, c, C], TARP[2]); s.wpoly([C, c, b, B], TARP[1]);
  s.wpoly([a, b, c, d], TARP[3]);
  line(s, a, b, TARP[4]); line(s, a, d, TARP[4]); line(s, d, c, TARP[4]); line(s, c, C, TARP[0]);
  const m = (x0 + x1) / 2;
  line(s, D, [m - 3, y1 - i, z - 1], ROPE[2]); line(s, [m - 3, y1 - i, z - 1], [m - 3, y0 + i, z], ROPE[1]);
  line(s, [m + 4, y1 - 0.5, 1], [m + 2, y1 - i, z - 1], TARP[1]);
}

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 3, 2), X = w * 16, Y = h * 16, s = new Surf(extent(p));
  const kx = X / 48, ky = Y / 32, at = (x, y) => [x * kx, y * ky];
  const items = [];
  const add = (x, y, f, layer = 0) => { const [a, b] = at(x, y); items.push([a + b + layer * 100, () => f(a, b)]); };
  add(9, 7, (x, y) => keg(s, x, y, 0, 4.5, 11));
  add(18, 6, (x, y) => crate(s, x - 4, y - 4, x + 5, y + 4, 0, 9));
  add(19, 6, (x, y) => sack(s, x, y, 9, 3.6), 1);
  add(33, 9, (x, y) => tarp(s, x - 10, y - 8, x + 12, y + 8, 11));
  add(8, 17, (x, y) => crate(s, x - 4, y - 4, x + 4, y + 4, 0, 8, OAK));
  add(18, 17, (x, y) => bale(s, x - 4.5, y - 4, x + 5.5, y + 4, 0, 8, CLOTH[0]));
  add(16, 17, (x, y) => sack(s, x, y, 8, 4), 1);
  add(6, 26, (x, y) => sack(s, x, y, 0, 4.2));
  add(13, 27, (x, y) => sack(s, x, y, 0, 3.6, CLOTH[2]));
  add(24, 25, (x, y) => keg(s, x, y, 0, 4.2, 10));
  add(31, 22, (x, y) => bale(s, x - 4, y - 3.5, x + 4, y + 3.5, 0, 6, CLOTH[1]));
  add(35, 27, (x, y) => crate(s, x - 3.5, y - 3.5, x + 3.5, y + 3.5, 0, 7));
  add(44, 21, (x, y) => keg(s, Math.min(x, X - 5), y, 0, 4, 9, PALE));
  add(43, 28, (x, y) => sack(s, x, y, 0, 3.6));
  items.sort((a, b) => a[0] - b[0]).forEach(i => i[1]());
  // spilt grain in front of the sacks
  for (let i = 0; i < 14; i++) { const [x, y] = V((9 + (i * 7) % 11) * kx, (29 + (i % 3)) * ky); s.set(x, y, GRAIN[2 + (i % 3)]); }
  s.outline();
  s.blit(g, fx, fy);
}
