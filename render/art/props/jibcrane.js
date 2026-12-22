// Engine prop art: jibcrane (a stone quay crane: a squat round ashlar tower on a plinth, a turning timber house with a
// shingle roof, a long braced jib with its stays, a netted cargo). p: { w (default 2), v (0: jib toward +y, 1: toward +x) }.
// Foot = the footprint's north corner (w x 1 tiles). anchors.hook: the jib tip.
import { Surf, ramp, rgbOf, V, footExtent, line, dimsOf, gable, cyl } from './_yard-kit.js';
import { beam, bale } from './treadcrane.js';

export const name = 'jibcrane';
export const frames = 1;
const STONE = ramp('#a39a8c'), WOOD = ramp('#8a5a35'), PALE = ramp('#b9854c'), SLATE = ramp('#4f6079'), IRON = ramp('#4a4450');
const ROPE = rgbOf('#d6bd8a'), GLASS = rgbOf('#3d5687'), DOOR = rgbOf('#4a2e28');
const REACH = 48, TZ = 64;

const dirOf = p => (p && (p.v | 0) === 1 ? 'x' : 'y');
/** Local (side, along) about the tower's middle to world: `along` runs the way the jib points. */
const at = (dir, cx, cy) => (b, a, z) => (dir === 'y' ? [cx + b, cy + a, z] : [cx + a, cy + b, z]);

export function extent(p) {
  const [w] = dimsOf(p, 2, 1), y = dirOf(p) === 'y';
  return footExtent(w, 1, 0, 76, y ? [46, 0, 4, 4] : [4, 0, 46, 4]);
}

export function draw(g, p, fx, fy) {
  const [w] = dimsOf(p, 2, 1), X = w * 16, dir = dirOf(p), cx = X / 2, P = at(dir, cx, 8), s = new Surf(extent(p));
  const box = (b0, a0, b1, a1, z0, z1, R, tex) => {
    const [x0, y0] = P(b0, a0, 0), [x1, y1] = P(b1, a1, 0);
    s.box(x0, y0, x1, y1, z0, z1, R, tex);
  };
  // the paved plinth over the footprint
  s.box(0.5, 0.5, X - 0.5, 15.5, 0, 4, STONE, (f, x, y, base) => (f !== 't' && ((x + (y & 2 ? 4 : 0)) % 8 === 0) ? STONE[0] : base));
  // the round tower: courses of ashlar, a door, a corbelled lip
  cyl(s, cx, 8, 9.5, 4, 22, STONE, STONE[3]);
  const [vx, vy] = V(cx, 8), rx = 9.5 * Math.SQRT2, ry = rx / 2;
  for (let x = Math.ceil(vx - rx); x < vx + rx; x++) {
    const u = (x + 0.5 - vx) / rx, e = ry * Math.sqrt(Math.max(0, 1 - u * u));
    for (let z = 8, k = 0; z < 22; z += 5, k++) {
      s.set(x, Math.round(vy - z + e), STONE[u > 0.6 ? 0 : 1]);
      if ((x + k * 4 + 80) % 8 === 0) for (let j = 1; j < 5 && z + j < 22; j++) s.set(x, Math.round(vy - z - j + e), STONE[u > 0.6 ? 0 : 1]);
    }
  }
  { const x = Math.round(vx - 5), y = Math.round(vy - 4 + ry * 0.9); s.rect(x, y - 8, 4, 9, DOOR); s.rect(x + 1, y - 9, 2, 1, DOOR); s.set(x + 3, y - 4, IRON[4]); }
  cyl(s, cx, 8, 10.5, 22, 25, STONE, STONE[4]);
  // the back stay mast, then the turning house with its boards, window and shingle roof
  box(-8, -9, 8, 7, 25, 27, WOOD);
  box(-7, -8, 7, 6, 27, 38, PALE, (f, x, y, base) => (x % 4 === 0 ? PALE[f === 'l' ? 1 : 0] : base));
  { const [x0, y0] = P(-7, -8, 0), [x1, y1] = P(7, 6, 0);
    for (const [f, a] of [['l', 4], ['r', 5]]) for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      const q = f === 'l' ? V(x0 + a + i, y1, 31 + j) : V(x1, y1 - a - i, 31 + j);
      s.set(q[0], q[1], j === 0 || j === 4 || i === 0 ? WOOD[0] : GLASS);
    }
    gable(s, x0, y0, x1, y1, 38, 46, SLATE, PALE[1]); }
  const head = P(0, -2, 66), tip = P(0, REACH, TZ);
  beam(s, P(0, -2, 43), head, WOOD, 3);
  line(s, head, P(0, -12, 28), ROPE);
  // the long jib with a second timber under it and cross braces
  const lo = P(0, 6, 24), foot = P(0, 6, 32);
  beam(s, lo, tip, WOOD, 2);
  beam(s, foot, tip, PALE, 3);
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  for (let i = 1; i < 5; i++) {
    line(s, mix(lo, tip, i / 6), mix(foot, tip, i / 6), PALE[2]);
    line(s, mix(lo, tip, (i - 1) / 6), mix(foot, tip, i / 6), WOOD[2]);
  }
  line(s, head, tip, ROPE);
  const [hx, hy] = V(...tip).map(Math.round);
  s.ell(hx + 0.5, hy + 2.5, 2.5, 2.5, IRON[2]); s.set(hx, hy + 2, IRON[4]);
  bale(s, hx, hy + 4, 18);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w] = dimsOf(p, 2, 1); return { hook: V(...at(dirOf(p), w * 8, 8)(0, REACH, TZ)).map(Math.round) }; };
