// Engine prop art: bondstore (a brick warehouse of two floors: coursed brick, rows of small arched windows, a column of
// loading doors with a hoist beam over them, a slate or tile gable roof). p: { w, h tiles (default 4x2), v 0..5 brick and
// roof }. Foot = the footprint's north corner. anchors.door: the ground loading door.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, gable, windowOn, line, GLASS } from './_yard-kit.js';

export const name = 'bondstore';
export const frames = 1;
const BRICK = ['#9a4a36', '#86563c', '#b2784a', '#7f726a', '#a5523c', '#6e5a50'].map(ramp);
const ROOF = ['#56606e', '#8a3c30', '#56606e', '#4e5a52', '#6a5e70', '#8a3c30'].map(ramp);
const WOOD = ramp('#5a3a26'), SILL = rgbOf('#d8ccb4'), ROPE = rgbOf('#2a2228');
const H = 28;
export function extent(p) { const [w, h] = dimsOf(p, 4, 2); return footExtent(w, h, 0, H + Math.min(w, h) * 6 + 4, [3, 3, 3, 3]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 4, 2), v = Math.abs(p && p.v | 0) % 6, X = w * 16, Y = h * 16, B = BRICK[v], s = new Surf(extent(p));
  const x0 = 1, y0 = 1, x1 = X - 1, y1 = Y - 1;
  // coursed brick: a mortar line every 3 px, the joints staggered course by course
  s.box(x0, y0, x1, y1, 0, H, B, (f, x, y, base) => {
    if (f === 't') return null;
    const z = f === 'l' ? (x + 2 * y1) / 2 - y : (2 * x1 - x) / 2 - y, row = Math.floor(z / 3);
    if (Math.round(z) % 3 === 0 || (x + row * 3) % 8 === 0) return f === 'l' ? B[1] : B[0];
    return base;
  });
  // a stone band between the floors
  for (let a = x0; a <= x1; a += 0.5) { const [x, y] = V(a, y1, 14); s.set(x, y, SILL); }
  for (let a = y0; a <= y1; a += 0.5) { const [x, y] = V(x1, a, 14); s.set(x, y, B[3]); }
  // windows: two rows on the long front face and the end; the loading-door column in the front's middle
  const mid = Math.round((x1 - x0) / 2) - 3;
  for (let a = 4; a < x1 - x0 - 4; a += 7) {
    if (Math.abs(a - mid) < 7) continue;
    for (const z of [4, 18]) windowOn(s, 'l', x0, y0, x1, y1, a, z, 3, 6, GLASS, SILL);
  }
  for (let a = 4; a < y1 - y0 - 4; a += 7) for (const z of [4, 18]) windowOn(s, 'r', x0, y0, x1, y1, a, z, 3, 6, GLASS, SILL);
  for (const [z, hh] of [[0, 11], [16, 9]]) for (let i = 0; i < 6; i++) for (let j = 0; j < hh; j++) {
    const [x, y] = V(x0 + mid + i, y1, z + j); s.set(x, y, i === 0 || i === 5 || j === hh - 1 ? WOOD[0] : (i & 1 ? WOOD[1] : WOOD[2]));
  }
  // the hoist beam over the doors, its rope and hook
  const ba = x0 + mid + 3;
  s.box(ba - 1, y1, ba + 1, y1 + 5, H - 2, H, WOOD);
  line(s, [ba, y1 + 4, H - 2], [ba, y1 + 4, 15], ROPE);
  gable(s, x0, y0, x1, y1, H, H + Math.min(x1 - x0, y1 - y0) * 0.38, ROOF[v], B[1]);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w, h] = dimsOf(p, 4, 2); return { door: V(w * 8, h * 16 - 1, 0).map(Math.round) }; };
