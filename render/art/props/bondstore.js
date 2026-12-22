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
const PLASTER = ['#e8d6ac', '#dfcda8', '#eadab6'].map(ramp), STONE = ramp('#a89880'), BEAM = ramp('#54341f');
const SIGN = ['#35579c', '#3f7a54', '#a8383a'].map(ramp), GOLD = ramp('#e8b63c');
export function extent(p) { const [w, h] = dimsOf(p, 4, 2); return footExtent(w, h, 0, H + Math.min(w, h) * 6 + 4, [3, 3, 3, 3]); }

export function draw(g, p, fx, fy) {
  if (Math.abs(p && p.v | 0) % 6 > 2) return guild(g, p, fx, fy);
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
/** v 3..5: the half-timbered guild warehouse. */
function guild(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 4, 2), v = Math.abs(p.v | 0) % 6, X = w * 16, Y = h * 16, s = new Surf(extent(p));
  const P = PLASTER[v - 3], x0 = 1, y0 = 1, x1 = X - 1, y1 = Y - 1, gx = x1 - 2, gy = y1 - 2, J = 13;
  const mid = Math.round((x1 - x0) / 2) - 3, ba = x0 + mid + 3;
  // painters for the +y (lit) and +x walls: a runs left to right in view
  const front = at => (a, z, c) => { const [x, y] = V(x0 + a, at, z); s.set(x, y, c); };
  const side = (at, from) => (a, z, c) => { const [x, y] = V(at, from - a, z); s.set(x, y, c); };
  const opening = (put, a, z, ww, hh, k) => {
    for (let i = -1; i <= ww; i++) for (let j = -1; j <= hh; j++) put(a + i, z + j, i < 0 || i === ww || j === hh ? BEAM[k] : j < 0 ? SILL : GLASS);
  };
  // the ground floor: rubble stone, set back under the jetty
  s.box(x0, y0, gx, gy, 0, J, STONE, (f, x, y, base) => {
    if (f === 't') return null;
    const z = Math.round(f === 'l' ? (x + 2 * gy) / 2 - y : (2 * gx - x) / 2 - y);
    return z % 4 === 0 || (x + (z >> 2) * 3) % 7 === 0 ? (f === 'l' ? STONE[1] : STONE[0]) : z > J - 3 ? STONE[0] : base;
  });
  const low = front(gy), lowSide = side(gx, gy);
  for (let a = 4; a < gx - x0 - 4; a += 8) if (Math.abs(a + 1 - mid - 3) > 7) opening(low, a, 4, 3, 4, 1);
  for (let a = 4; a < gy - y0 - 4; a += 8) opening(lowSide, a, 4, 3, 4, 0);
  for (let i = -1; i <= 7; i++) for (let z = 0; z <= 11; z++) {
    const corner = z > 9 && (i < 1 || i > 5);
    low(mid + i, z, i < 0 || i === 7 || z === 11 || corner ? BEAM[1] : i === 3 ? WOOD[0] : i & 1 ? WOOD[2] : WOOD[3]);
  }
  // the jettied upper floor on its joist ends
  s.box(x0, y0, x1, y1, J, H, P);
  const up = front(y1), upSide = side(x1, y1);
  for (const [put, len, k] of [[up, x1 - x0, 1], [upSide, y1 - y0, 0]]) {
    const bays = Math.max(1, Math.round(len / 11)), bw = len / bays;
    for (let a = 0; a < len; a++) {
      for (const z of [J, J + 1, H - 2, H - 1]) put(a, z, BEAM[z === J + 1 ? 2 + k : 1 + k]);
      put(a, J + 6, BEAM[1 + k]);
      if (a % 4 === 1) { put(a, J - 1, BEAM[2]); put(a, J - 2, BEAM[0]); }
    }
    for (let i = 0; i <= bays; i++) for (let z = J; z < H; z++) {
      const a = Math.min(len - 2, Math.round(i * bw));
      put(a, z, BEAM[1 + k]); put(a + 1, z, BEAM[k]);
    }
    for (let i = 0; i < bays; i++) {
      const a = Math.round(i * bw), b = Math.round((i + 1) * bw);
      // a brace under each window, then the window
      for (let j = 0; j <= 4; j++) { const q = j / 4, d = Math.round(q * (b - a - 3)); put(i & 1 ? b - d - 1 : a + d + 2, J + 2 + j, BEAM[1 + k]); }
      opening(put, Math.round((a + b) / 2) - 1, J + 8, 3, 4, 1);
    }
  }
  gable(s, x0, y0, x1, y1, H, H + Math.min(x1 - x0, y1 - y0) * 0.38, ROOF[v], P[1]);
  // the loft door and the hoist beam, its rope and a slung bale
  for (let i = -4; i <= 3; i++) for (let z = J + 2; z < H - 2; z++) up(mid + 3 + i, z, i === -4 || i === 3 || z === H - 3 ? BEAM[0] : i === -1 ? WOOD[0] : WOOD[2]);
  s.box(ba - 1, y1, ba + 1, y1 + 5, H - 3, H - 1, BEAM);
  line(s, [ba, y1 + 4, H - 3], [ba, y1 + 4, 12], SILL);
  s.box(ba - 3, y1 + 2, ba + 2, y1 + 5, 7, 12, ramp('#c2a06a'));
  line(s, [ba - 3, y1 + 5, 10], [ba + 2, y1 + 5, 10], ROPE);
  // the guild sign hanging from an iron bracket near the far end
  const [sx, sy] = V(x0 + 5, y1 + 4, J + 3), S = SIGN[v - 3];
  line(s, [x0 + 5, y1, J + 4], [x0 + 5, y1 + 5, J + 4], ROPE);
  s.rect(sx - 4, sy, 8, 9, GOLD[1]);
  s.rect(sx - 3, sy + 1, 6, 7, S[2]);
  s.rect(sx - 1, sy + 2, 2, 5, GOLD[3]); s.rect(sx - 2, sy + 3, 4, 2, GOLD[2]);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w, h] = dimsOf(p, 4, 2); return { door: V(w * 8, h * 16 - 1, 0).map(Math.round) }; };
