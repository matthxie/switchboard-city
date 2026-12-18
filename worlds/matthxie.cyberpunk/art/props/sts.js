// Quay crane (ship-to-shore): an A-frame portal on two crane rails across the apron, a boom out over the water with a trolley
// and a spreader, a machinery house on the backreach, red beacons on the apex and the boom tip, hazard stripes on the legs.
// Drawn two ways: working over a held berth (the berth art, bay.js: the boom down over the hull, the spreader lifting a
// container off it) and parked at the end of the crane rails (this prop: the boom raised, the spreader up).
//
// Crane frame (px): a = along the boom, 0 at the waterside legs, + out to sea; b = across, 0 on the crane's middle; z up.
// The waterside legs stand 3 tiles inland of the land end of the bay they serve, the landside legs 2 tiles further in.
//
// Prop p: { v, w, h }: v & 3 = the facing of the quay (seaward: 0 +x, 1 +y, 2 -x, 3 -y). Footprint: 1 tile across by 3 tiles
// inland (the waterside legs' tile, the tile between, the landside legs' tile). Pivot: the footprint's NORTH corner.
import { canvasOf, ramp } from '../px.js';
import { box, shadow, view, bar, boxExt } from './_kit.js';

export const name = 'sts';
export const frames = 1;
export const emissive = true;
const R = ramp('#5f7896'), YEL = [232, 190, 52], BLK = [28, 26, 38], RED = [255, 42, 58], CAB = [255, 214, 120];
export const SPAN = 32, HALF = 11, TOPZ = 40, BOOMZ = 44, APEX = 70, BACK = -44, REACH = 84;

/** Where the crane frame lies in a sprite's world px for a quay facing `face`: (a, b, z) -> [x, y, z], with the waterside legs'
 *  line through (ox, oy). */
export const frameOf = (face, ox, oy) => {
  const s = face === 0 || face === 1 ? 1 : -1;
  return face & 1 ? (a, b, z) => [ox + b, oy + s * a, z] : (a, b, z) => [ox + s * a, oy + b, z];
};

/** The world box of a crane in frame M (for extent()). */
export function craneExt(M, up) {
  const pts = [];
  for (const a of [BACK - 6, up ? 30 : REACH + 2]) for (const b of [-HALF - 3, HALF + 3]) pts.push(M(a, b, 0));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  return boxExt(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), -1, up ? APEX + 46 : APEX + 6, 3);
}

/**
 * Draw a crane into pixel canvas c. M: frame (frameOf). o: { up (parked, boom raised), lit, load (a container colour on
 * the spreader, or null) }.
 */
export function drawCrane(c, M, { up = false, lit = false, load = null } = {}) {
  const P = (a, b, z) => M(a, b, z);
  const legCol = (k, t) => (t < 0.3 ? ((Math.floor(t * 36) & 1) ? YEL : BLK) : k === 0 ? R[3] : k === 1 ? R[2] : R[1]);
  const beam = (a0, a1, b, z, h, col = R) => {
    const p0 = P(a0, b, 0), p1 = P(a1, b, 0), cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2;
    const hx = Math.abs(p1[0] - p0[0]) / 2 || 1.6, hy = Math.abs(p1[1] - p0[1]) / 2 || 1.6;
    box(c, cx, cy, hx, hy, z, z + h, { top: col[4], l: col[3], r: col[1], deco: (f, aa, bb, zz) => (f !== 'top' && zz === z ? col[0] : null) });
  };
  shadow(c, ...view(...P(-SPAN / 2, 0, 0).slice(0, 2)), 22, 9, 50);
  // the far side's legs first (the one with the smaller x + y on screen)
  const sides = [-HALF, HALF].sort((p, q) => { const a = P(0, p, 0), b = P(0, q, 0); return (a[0] + a[1]) - (b[0] + b[1]); });
  for (const b of sides) {
    bar(c, P(0, b, 0), P(0, b, TOPZ), 3, legCol);                       // waterside leg
    bar(c, P(-SPAN, b, 0), P(-SPAN, b, TOPZ), 3, legCol);              // landside leg
    bar(c, P(-SPAN, b, 20), P(0, b, 20), 2, [R[3], R[1]]);             // sill beam
    bar(c, P(-SPAN, b, TOPZ), P(0, b, TOPZ), 3, [R[4], R[2], R[1]]);   // portal top
    for (const a of [-SPAN, 0]) { const [x, y] = view(...P(a, b, 0)); c.rect(x - 2, y - 1, 5, 2, R[0]); }   // bogies on the rail
  }
  for (const a of [-SPAN, 0]) bar(c, P(a, -HALF, TOPZ - 2), P(a, HALF, TOPZ - 2), 3, [R[4], R[2], R[1]]);   // cross girders
  // A-frame apex and the machinery house on the backreach
  const apex = P(-SPAN / 2 + 4, 0, APEX);
  bar(c, P(-SPAN, 0, TOPZ), apex, 2, [R[3], R[1]]); bar(c, P(0, 0, TOPZ), apex, 2, [R[3], R[1]]);
  beam(BACK, -SPAN + 6, 0, BOOMZ, 5);                                    // backreach girder
  { const [hx, hy] = P(BACK + 8, 0, 0); box(c, hx, hy, 6, 6, BOOMZ + 5, BOOMZ + 13, { top: R[4], l: R[3], r: R[1], deco: (f, a, b, z) => (f === 'l' && z === BOOMZ + 9 && Math.abs(a) < 3 ? R[0] : null) }); }
  if (up) {
    // the boom raised: hinged at the waterside legs, standing steeply up and out
    const tip = P(28, 0, BOOMZ + 76);
    for (const b of [-3, 3]) bar(c, P(-SPAN + 6, b, BOOMZ + 2), P(0, b, BOOMZ + 2), 3, [R[4], R[2], R[1]]);
    for (const b of [-3, 3]) bar(c, P(0, b, BOOMZ + 2), P(28, b, BOOMZ + 76), 3, [R[4], R[2], R[1]]);
    for (let k = 1; k < 6; k++) { const t = k / 6; bar(c, P(28 * t, -3, BOOMZ + 2 + 74 * t), P(28 * t, 3, BOOMZ + 2 + 74 * t), 1, [R[3]]); }
    bar(c, apex, tip, 1, [R[2]]); bar(c, apex, P(BACK, 0, BOOMZ + 5), 1, [R[2]]);
    beam(-14, -6, 0, BOOMZ + 5, 3, R);                                    // the trolley, parked on the backreach
    c.outline();
    for (const q of [apex, tip]) beacon(c, q, lit);
  } else {
    beam(-SPAN + 6, REACH, 0, BOOMZ, 4);                                  // the boom over the water
    const tip = P(REACH - 2, 0, BOOMZ + 5);
    bar(c, apex, tip, 1, [R[2]]); bar(c, apex, P(BACK, 0, BOOMZ + 5), 1, [R[2]]);
    const ta = 62;                                                        // trolley over the hull, ropes, spreader
    beam(ta - 4, ta + 4, 0, BOOMZ + 4, 3, R);
    const sz = 20;
    for (const b of [-3, 3]) bar(c, P(ta, b, BOOMZ + 3), P(ta, b, sz + 3), 1, [R[1]]);
    if (load) { const [lx, ly] = P(ta, 0, 0); const L = ramp(load); box(c, lx, ly, 3.4, 3.4, sz - 5, sz, { top: L[3], l: L[2], r: L[1], deco: (f, a, b, z) => (f !== 'top' && z === sz - 5 ? L[0] : null) }); }
    { const [sx, sy] = P(ta, 0, 0); box(c, sx, sy, 4, 4, sz, sz + 2, { top: YEL, l: [196, 158, 40], r: [150, 118, 30] }); }
    c.outline();
    beacon(c, apex, lit); beacon(c, tip, lit);
    // the operator's cab under the boom, lit; floodlights down onto the hull at night
    const [cx, cy] = view(...P(ta - 10, 0, BOOMZ - 2));
    (lit ? c.glow : c.set).call(c, cx, cy, CAB); (lit ? c.glow : c.set).call(c, cx + 1, cy, CAB);
    if (lit) for (let k = 0; k < 4; k++) { const [fx, fy] = view(...P(ta, 0, BOOMZ - 4 - k * 6)); c.glow(fx, fy, [255, 236, 190], 40 - k * 8); }
  }
}
function beacon(c, q, lit) {
  const [px, py] = view(...q);
  (lit ? c.glow : c.set).call(c, px, py - 1, RED); (lit ? c.glow : c.set).call(c, px, py - 2, RED);
  if (lit) { c.glow(px - 1, py - 1, RED, 90); c.glow(px + 1, py - 1, RED, 90); c.glow(px, py - 3, RED, 60); }
}

// the prop: the waterside legs' tile is the footprint's seaward end; its centre is the legs' line
const propFrame = face => (face === 1 ? frameOf(1, 8, 40) : face === 3 ? frameOf(3, 8, 8) : face === 0 ? frameOf(0, 40, 8) : frameOf(2, 8, 8));
export function extent(p, style) { return craneExt(propFrame(((p && p.v) | 0) & 3), true); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const M = propFrame(((p && p.v) | 0) & 3), c = canvasOf(...craneExt(M, true));
  drawCrane(c, M, { up: true, lit });
  c.flush(g, fx, fy, eg);
}
