// Shared pixel kit for the industrial props (steam and portal cranes, gantries, container stacks, brick stores, tanks,
// rails, wagons, masts, paved aprons). Original art in the style of the other engine props: 5-tone ramps (shadows toward
// indigo, highlights toward warm yellow), light from the front left (+y faces lit, +x faces in shade), a 1px tinted
// outline. World px: 16 a tile; the foot point (0, 0, 0) is the footprint's north corner; view = (x - y, (x + y) / 2 - z).
// Pure and deterministic: no clock, no randomness (h2 for per-piece variety).
import { Surf as Base, ramp, rgbOf, h2, dk, lt } from './pa2-kit.js';
import { boxExtent } from './_quay-kit.js';

export { ramp, rgbOf, h2, dk, lt, boxExtent };

/** The PA2 surface plus a view-px rectangle fill. */
export class Surf extends Base {
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
}

/** View px of a world point. */
export const V = (x, y, z = 0) => [x - y, (x + y) / 2 - z];

/** Footprint dims of p in tiles: [w, h], at least 1 each. */
export const dimsOf = (p, dw = 1, dh = 1) => [Math.max(1, (p && p.w | 0) || dw), Math.max(1, (p && p.h | 0) || dh)];

/** A 1px line between two world points (both ends included). */
export function line(s, a, b, c) {
  const [x0, y0] = V(...a), [x1, y1] = V(...b), n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) s.set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c);
}

/** A lattice girder between world points a and b: two chords `w` view px apart (one lit, one shaded) and a zigzag web. */
export function lattice(s, a, b, w, R, step = 4) {
  const [ax, ay] = V(...a), [bx, by] = V(...b), L = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / L, ny = (bx - ax) / L;   // screen normal
  const o = w / 2, n = Math.max(1, Math.round(L / step));
  const at = (k, side) => [ax + (bx - ax) * k + nx * o * side, ay + (by - ay) * k + ny * o * side];
  const seg = (p, q, c) => { const m = Math.max(1, Math.ceil(Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])))); for (let i = 0; i <= m; i++) s.set(p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m, c); };
  for (let i = 0; i < n; i++) seg(at(i / n, i & 1 ? 1 : -1), at((i + 1) / n, i & 1 ? -1 : 1), R[1]);
  seg(at(0, -1), at(1, -1), R[3]);
  seg(at(0, 1), at(1, 1), R[1]);
}

/** A vertical cylinder (radius r world px about (cx, cy), z0..z1): body shaded across, a lit rim and a top disc. */
export function cyl(s, cx, cy, r, z0, z1, R, top = R[3]) {
  const [vx, vy] = V(cx, cy), rx = r * Math.SQRT2, ry = r * Math.SQRT2 / 2;
  for (let x = Math.floor(vx - rx); x <= Math.ceil(vx + rx); x++) {
    const u = (x + 0.5 - vx) / rx;
    if (Math.abs(u) > 1) continue;
    const e = ry * Math.sqrt(1 - u * u), col = u < -0.55 ? R[3] : u < 0.1 ? R[2] : u < 0.6 ? R[1] : R[0];
    for (let y = Math.round(vy - z1); y <= Math.round(vy - z0 + e); y++) s.set(x, y, col);
  }
  s.ell(vx, vy - z1, rx, ry, top);
}

/** A gabled roof over the box x0..x1, y0..y1 from eaves height ze to ridge height zr, the ridge along the longer side. */
export function gable(s, x0, y0, x1, y1, ze, zr, roof, wall) {
  const o = 2;
  if (x1 - x0 >= y1 - y0) {
    const ym = (y0 + y1) / 2;
    s.wpoly([[x0 - o, y0 - o, ze], [x1 + o, y0 - o, ze], [x1 + o, ym, zr], [x0 - o, ym, zr]], roof[1]);
    s.wpoly([[x1, y0, ze], [x1, y1, ze], [x1, ym, zr]], wall);
    s.wpoly([[x0 - o, ym, zr], [x1 + o, ym, zr], [x1 + o, y1 + o, ze], [x0 - o, y1 + o, ze]], (x, y) => ((y & 1) ? roof[2] : roof[3]));
    line(s, [x0 - o, ym, zr], [x1 + o, ym, zr], roof[4]);
  } else {
    const xm = (x0 + x1) / 2;
    s.wpoly([[x0 - o, y0 - o, ze], [xm, y0 - o, zr], [xm, y1 + o, zr], [x0 - o, y1 + o, ze]], (x, y) => ((y & 1) ? roof[2] : roof[3]));
    s.wpoly([[x0, y1, ze], [x1, y1, ze], [xm, y1, zr]], wall);
    s.wpoly([[xm, y0 - o, zr], [x1 + o, y0 - o, ze], [x1 + o, y1 + o, ze], [xm, y1 + o, zr]], roof[1]);
    line(s, [xm, y0 - o, zr], [xm, y1 + o, zr], roof[4]);
  }
}

/** A window (glass with a light sill) on a +y face (face 'l') or +x face ('r') at along-position a, height z, w x h px. */
export function windowOn(s, face, x0, y0, x1, y1, a, z, w, h, glass, frame) {
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
    const p = face === 'l' ? V(x0 + a + i, y1, z + j) : V(x1, y1 - a - i, z + j);
    s.set(p[0], p[1], j === 0 ? frame : glass);
  }
}

/** Glass colours (flat, exact) that the classic lightUp would warm at night; kept identical so a lit look stays possible. */
export const GLASS = rgbOf('#3d5687'), GLASS_LIGHT = rgbOf('#5a74a8');

/** The extent of a footprint w x h tiles with heights z0..z1 and extra margins [left, top, right, bottom] in view px. */
export function footExtent(w, h, z0, z1, m = [0, 0, 0, 0]) {
  const e = boxExtent([[0, 0, w * 16, h * 16, z0, z1]]);
  return [e[0] - m[0], e[1] - m[1], e[2] + m[2], e[3] + m[3]];
}

/** Container colours (muted, so a yard reads as a patchwork, not a rainbow). */
export const BOX_COLS = ['#b0473a', '#3f6e9e', '#4f8a5b', '#d08a3a', '#5a8f96', '#8c8a84', '#c9b24a', '#7a4f7e', '#a35d3a'].map(ramp);
