// Yard gantry crane (rail-mounted): a portal over a container block, its legs on the lanes either side of the block, a
// girder across at GIRDER px on which a trolley runs (movers/trolley.js), a cab on one leg, a red beacon on top.
// Footprint: 1 tile along the quay's axis (p.dir 'x' or 'y') by 4 tiles across it (lane, 2 block rows, lane). Pivot: the
// footprint's NORTH corner.
import { canvasOf, ramp } from '../px.js';
import { box, shadow, view, bar, boxExt } from './_kit.js';

export const name = 'rmg';
export const frames = 1;
export const emissive = true;
export const GIRDER = 34;
const R = ramp('#6b7c58'), YEL = [232, 190, 52], BLK = [28, 26, 38], RED = [255, 42, 58];
const dims = p => ((p && p.dir) === 'y' ? [64, 16] : [16, 64]);
export function extent(p, style) { const [W, H] = dims(p); return boxExt(-2, -2, W + 2, H + 2, -1, GIRDER + 12, 3); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const alongX = (p && p.dir) !== 'y', c = canvasOf(...extent(p, style));
  const w = (a, b, z) => (alongX ? [a, b, z] : [b, a, z]);       // a along the quay (0..16), b across (0..64)
  const legCol = (k, tt) => (tt < 0.25 ? ((Math.floor(tt * 30) & 1) ? YEL : BLK) : k === 0 ? R[3] : R[1]);
  shadow(c, ...view(...w(8, 32, 0)), 22, 8, 40);
  for (const b of [6, 58]) {                                       // the far portal first
    for (const a of [2, 14]) bar(c, w(a, b, 0), w(a, b, GIRDER), 2, legCol);
    bar(c, w(1, b, 4), w(15, b, 4), 2, [R[2], R[0]]);              // the bogie beam on the rail
  }
  for (const a of [2, 14]) bar(c, w(a, 4, GIRDER), w(a, 60, GIRDER), 3, [R[4], R[2], R[1]]);   // the twin girders
  for (const b of [6, 58]) bar(c, w(1, b, GIRDER + 1), w(15, b, GIRDER + 1), 2, [R[3], R[1]]);
  const [hx, hy] = w(8, 54, 0).slice(0, 2);
  box(c, hx, hy, alongX ? 4 : 3, alongX ? 3 : 4, GIRDER - 9, GIRDER - 2, { top: R[4], l: R[3], r: R[1] });   // the cab
  c.outline();
  const [cx, cy] = view(...w(8, 54, GIRDER - 5));
  (lit ? c.glow : c.set).call(c, cx - 1, cy, [255, 214, 120]); (lit ? c.glow : c.set).call(c, cx, cy, [255, 214, 120]);
  const [bx, by] = view(...w(8, 6, GIRDER + 4));
  (lit ? c.glow : c.set).call(c, bx, by, RED); if (lit) { c.glow(bx, by - 1, RED, 120); c.glow(bx - 1, by, RED, 70); c.glow(bx + 1, by, RED, 70); }
  c.flush(g, fx, fy, eg);
}
