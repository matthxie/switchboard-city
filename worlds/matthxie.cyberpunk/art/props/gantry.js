// Container gantry crane (ship-to-shore): two A-frame portals straddling the quay, a long boom reaching out over the water, a
// trolley with a spreader, red beacons on the apex and the boom tip, hazard stripes on the legs. Footprint p.w x p.h tiles (2x2);
// p.dir 'y': the boom runs along +y (south-west), 'x': along +x (south-east). Pivot: the footprint's NORTH corner (like pad.js).
import { canvasOf, ramp, lt, dk } from '../px.js';
import { BODY } from '../palette.js';
import { box, shadow, bar, view, boxExt, neonCell } from './_kit.js';

export const name = 'gantry';
export const frames = 1;
export const emissive = true;
const R = ramp('#5f7896'), YEL = [232, 190, 52], BLK = [28, 26, 38], RED = [255, 42, 58], REACH = 62, TOPZ = 56, APEX = 84;
const dims = p => [Math.max(1, ((p && p.w) | 0) || 2) * 16, Math.max(1, ((p && p.h) | 0) || 2) * 16];
export function extent(p, style) { const [W, L] = dims(p), x = (p && p.dir) === 'x'; return x ? boxExt(-8, 0, W + REACH - 16, L, -1, APEX + 6, 4) : boxExt(0, -8, W, L + REACH - 16, -1, APEX + 6, 4); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const [W, L] = dims(p), x = (p && p.dir) === 'x', c = canvasOf(...extent(p, style)), N = Math.min(W, L), cb = N / 2;
  const w = (a, b, z) => (x ? [a, b, z] : [b, a, z]);                                  // local (along boom, across, z) -> world
  const leg = (a, b, tz) => bar(c, w(a, b, 0), w(N / 2, b, tz), 3, (k, t) => (t < 0.28 ? ((Math.floor(t * 40) & 1) ? YEL : BLK) : k === 0 ? R[3] : k === 1 ? R[2] : R[1]));
  const bm = (a0, a1, b, z, h = 3) => { const [cx, cy] = [w((a0 + a1) / 2, b, 0)[0], w((a0 + a1) / 2, b, 0)[1]], [hx, hy] = x ? [(a1 - a0) / 2, 2.2] : [2.2, (a1 - a0) / 2];
    box(c, cx, cy, hx, hy, z, z + h, { top: R[4], l: R[3], r: R[1], deco: (f, a, bb, zz) => (f === 'top' ? null : (Math.floor((x ? a : bb) + zz + 40) % 5 < 1 ? R[0] : zz === z ? R[0] : null)) }); };
  shadow(c, ...view(...w(N / 2, N / 2, 0)), 24, 9, 55);
  for (const b of [3, N - 3]) {                                                        // A-frame portals, far one first
    leg(3, b, TOPZ); leg(N - 3, b, TOPZ);
    bar(c, w(5, b, 26), w(N - 5, b, 26), 2, [R[3], R[1]]);                            // cross brace
  }
  bm(N / 2 - 2, N / 2 + 2, cb - 0.01, TOPZ - 4, 4);
  bar(c, w(N / 2, 3, TOPZ), w(N / 2, N - 3, TOPZ), 3, [R[4], R[2], R[1]]);          // portal top beam
  box(c, ...w(N / 2, cb, 0).slice(0, 2), 5, 5, TOPZ, TOPZ + 5, { top: R[4], l: R[3], r: R[1] });   // machinery house
  const mast = w(N / 2, cb, TOPZ + 5), apex = w(N / 2, cb, APEX), tip = w(REACH - 2, cb, TOPZ + 6), tail = w(-6, cb, TOPZ + 6);
  bm(-6, REACH, cb, TOPZ + 2, 4);                                                    // boom
  bar(c, mast, apex, 2, [R[3], R[1]]);
  bar(c, apex, tip, 1, [R[2]]); bar(c, apex, tail, 1, [R[2]]);                       // stays
  const ta = 44, tz = TOPZ + 6;                                                      // trolley, hoist ropes and spreader
  bm(ta - 3, ta + 3, cb, tz, 3);
  bar(c, w(ta - 2, cb - 2, tz), w(ta - 2, cb - 2, 36), 1, [R[1]]); bar(c, w(ta + 2, cb + 2, tz), w(ta + 2, cb + 2, 36), 1, [R[1]]);
  const [sx, sy] = w(ta, cb, 0); box(c, sx, sy, x ? 3.5 : 2.5, x ? 2.5 : 3.5, 33, 36, { top: R[4], l: R[2], r: R[0] });
  c.outline();
  for (const [q, d] of [[apex, 1], [tip, 1]]) { const [px, py] = view(...q); (lit ? c.glow : c.set).call(c, px, py - 1, RED); (lit ? c.glow : c.set).call(c, px, py - 2, RED); if (lit) { c.glow(px - 1, py - 1, RED, 90); c.glow(px + 1, py - 1, RED, 90); c.glow(px, py - 3, RED, 60); } }
  const [cx, cy] = view(...w(ta, cb, tz + 3)); (lit ? c.glow : c.set).call(c, cx, cy, [255, 214, 120]);
  c.flush(g, fx, fy, eg);
}
