// Shared kit for the small yard vehicles (ox carts, golems): a vehicle is drawn about its centre (0, 0) heading p.v
// (engine facing: 0 +x, 1 +y, 2 -x, 3 -y). Local boxes are given along (a) and across (b) the heading and turned into
// world boxes (a quarter turn keeps them axis-aligned), drawn farthest first.
import { Surf } from './_yard-kit.js';

const F = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** The world box of a local box [a0, b0, a1, b1, z0, z1] for heading v. */
export function turnBox(v, [a0, b0, a1, b1, z0, z1]) {
  const [fx, fy] = F[v & 3], sx = -fy, sy = fx, xs = [], ys = [];
  for (const a of [a0, a1]) for (const b of [b0, b1]) { xs.push(a * fx + b * sx); ys.push(a * fy + b * sy); }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), z0, z1];
}
/** Draw local boxes [[box, ramp, tex?], ...] for heading v, painter-sorted by the world box's far corner and height. */
export function drawRig(s, v, parts) {
  const list = parts.map(([b, R, tex]) => ({ w: turnBox(v, b), R, tex }));
  list.sort((p, q) => (p.w[0] + p.w[1]) - (q.w[0] + q.w[1]) || p.w[4] - q.w[4]);
  for (const { w, R, tex } of list) s.box(w[0], w[1], w[2], w[3], w[4], w[5], R, tex);
}
export { Surf };
