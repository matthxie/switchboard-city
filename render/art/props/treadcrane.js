// Engine prop art: treadcrane (a timber crane worked by a great treadwheel: a post-and-brace frame on a stone footing, the
// wheel beside it, a jib angled up and out with a rope, a hook and a netted bale of crates). p: { v (0: jib toward +y,
// 1: jib toward +x) }. Foot = the 1x1 footprint's north corner. anchors.hook: the jib tip, where the rope hangs.
import { Surf, ramp, rgbOf, V, footExtent, line } from './_yard-kit.js';

export const name = 'treadcrane';
export const frames = 1;
const STONE = ramp('#9d9586'), WOOD = ramp('#8a5a35'), PALE = ramp('#b9854c'), IRON = ramp('#4a4450'), CRATE = ramp('#b07a42');
const ROPE = rgbOf('#d6bd8a'), HOLLOW = rgbOf('#3b2630');
const HIGH = 48, REACH = 44;

/** A timber beam between world points a and b, `t` px thick: lit on top, shaded below. */
export function beam(s, a, b, R, t = 3) {
  const [x0, y0] = V(...a), [x1, y1] = V(...b), n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
    for (let k = 0; k < t; k++) s.set(steep ? x + k : x, steep ? y : y + k, k === 0 ? R[3] : k === t - 1 ? R[1] : R[2]);
  }
}

/** A netted bale of crates slung below the view point (x, y) on `drop` px of rope. */
export function bale(s, x, y, drop, rope = ROPE, R = CRATE) {
  for (let k = 1; k <= drop; k++) s.set(x, y + k, rope);
  const top = y + drop;
  s.set(x - 1, top + 1, IRON[3]); s.set(x, top + 1, IRON[2]);
  const crate = (cx, cy, w, h) => {
    s.poly([[cx - w, cy], [cx, cy + w / 2], [cx, cy + w / 2 + h], [cx - w, cy + h]], R[2]);
    s.poly([[cx, cy + w / 2], [cx + w, cy], [cx + w, cy + h], [cx, cy + w / 2 + h]], R[1]);
    s.poly([[cx - w, cy], [cx, cy - w / 2], [cx + w, cy], [cx, cy + w / 2]], R[4]);
    for (let i = 0; i < w; i++) { s.set(cx - w + i, cy + i / 2 + h / 2, R[0]); s.set(cx + w - 1 - i, cy + i / 2 + h / 2, R[0]); }
  };
  const cy = top + 8;
  crate(x, cy, 6, 6);
  // the net: cords from the hook over the load's corners, gathered under it
  for (const [dx, dy] of [[-6, 0], [0, 3], [6, 0]]) {
    const n = 10;
    for (let i = 0; i <= n; i++) s.set(x + dx * i / n, top + 1 + (cy + dy - top - 1) * i / n, rope);
    for (let i = 0; i <= 6; i++) s.set(x + dx, cy + dy + i, rope);
  }
  for (let i = 0; i <= 6; i++) { s.set(x - 6 + i, cy + 6 + i / 2, rope); s.set(x + 6 - i, cy + 6 + i / 2, rope); }
}

const dirOf = p => (p && (p.v | 0) === 1 ? 'x' : 'y');
/** Local (side, along) to world: `along` runs the way the jib points. */
const at = dir => (b, a, z) => (dir === 'y' ? [b, a, z] : [a, b, z]);

export function extent(p) {
  const y = dirOf(p) === 'y';
  return footExtent(1, 1, 0, 62, y ? [48, 0, 12, 0] : [12, 0, 48, 0]);
}

/** The treadwheel: two rims joined by boards, spokes and a hub on the near face; it turns in the jib's plane. */
function wheel(s, P, b0, b1, ac, zc, r) {
  const pt = (b, th, k = 1) => P(b, ac + Math.cos(th) * r * 1.12 * k, zc + Math.sin(th) * r * k);
  const disc = (b, k) => Array.from({ length: 24 }, (_, i) => pt(b, i / 24 * Math.PI * 2, k));
  const ring = (b, k, c) => { const q = disc(b, k); q.forEach((a, i) => line(s, a, q[(i + 1) % q.length], c)); };
  // the drum's curved tread boards, far rim to near rim
  for (let b = b0; b <= b1; b += 0.5) ring(b, 1, WOOD[1]);
  for (let i = 0; i < 16; i++) line(s, pt(b0, i / 16 * Math.PI * 2), pt(b1, i / 16 * Math.PI * 2), PALE[2]);
  // the near face: the dark inside of the drum, spokes, rim and hub
  s.wpoly(disc(b1, 0.82), HOLLOW);
  for (let i = 0; i < 6; i++) beam(s, pt(b1, 0.3, 0), pt(b1, i / 6 * Math.PI * 2 + 0.3, 0.85), PALE, 2);
  ring(b1, 1, PALE[3]); ring(b1, 0.93, PALE[2]); ring(b1, 0.86, WOOD[1]);
  const [hx, hy] = V(...pt(b1, 0, 0));
  s.ell(hx + 0.5, hy + 0.5, 2.5, 2.5, IRON[2]); s.set(hx, hy, IRON[4]);
}

export function draw(g, p, fx, fy) {
  const dir = dirOf(p), P = at(dir), s = new Surf(extent(p));
  // stone footing with mortar joints
  s.box(0.5, 0.5, 15.5, 15.5, 0, 5, STONE, (f, x, y, base) => (f !== 't' && (((x + (y & 4 ? 3 : 0)) % 6 === 0)) ? STONE[0] : base));
  // the back brace and the king post
  beam(s, P(5, 1, 5), P(6, 7, 36), WOOD, 2);
  beam(s, P(2, 8, 5), P(6, 8, 30), WOOD, 2);
  beam(s, P(6, 8, 5), P(6, 8, HIGH), WOOD, 4);
  // the stay from the post head down to the jib tip
  line(s, P(6, 8, HIGH), P(8, REACH, 45), ROPE);
  // the jib and its strut
  beam(s, P(7, 9, 9), P(8, REACH, 45), PALE, 3);
  beam(s, P(7, 9, 30), P(7.5, 23, 22), WOOD, 2);
  // the wheel beside the post, its axle and the winding rope up to the post head
  wheel(s, P, 10, 14, 6, 19, 12);
  line(s, P(12, 6, 30), P(6, 8, HIGH - 1), ROPE);
  s.box(...(dir === 'y' ? [5, 7, 8, 10] : [7, 5, 10, 8]), HIGH, HIGH + 2, IRON);
  const [hx, hy] = V(...P(8, REACH, 45)).map(Math.round);
  s.ell(hx + 0.5, hy + 1.5, 2, 2, IRON[2]);
  bale(s, hx, hy + 2, 13);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => ({ hook: V(...at(dirOf(p))(8, REACH, 45)).map(Math.round) });
