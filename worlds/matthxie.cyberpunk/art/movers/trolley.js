// The trolley of a yard gantry crane (props/rmg.js): it runs across the girder (the mover's z is the girder's height), its
// hoist ropes hanging to a spreader that holds a container below. p.head: the way it runs. Pivot: under its middle, on the
// girder.
import { canvasOf, ramp } from '../px.js';
import { prism, rotOf, view, bar, boxExt } from '../props/_kit.js';

export const name = 'trolley';
export const frames = 1;
export const emissive = true;
const HEADS = ['E', 'S', 'W', 'N'], R = ramp('#6b7c58'), LOAD = ramp('#b86a30'), DROP = 15;
export function extent(p, style) { return boxExt(-9, -9, 9, 9, -DROP - 7, 7, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const head = HEADS.includes(p && p.head) ? p.head : 'E', rot = rotOf(head), c = canvasOf(...extent(p, style));
  // the girders run across the heading: the trolley spans them
  for (const b of [-4, 4]) bar(c, [...rot(0, b), -DROP + 1], [...rot(0, b), 0], 1, [R[1]]);
  prism(c, { head, a0: -5.5, a1: 5.5, hw: 3, z0: -DROP - 6, z1: -DROP - 1, top: LOAD[3], l: LOAD[2], r: LOAD[1], deco: (f, a, b, z) => (z === -DROP - 6 ? LOAD[0] : Math.floor(a + 9) % 2 ? null : LOAD[1]) });
  prism(c, { head, a0: -6, a1: 6, hw: 3.4, z0: -DROP - 1, z1: -DROP + 1, top: [222, 184, 52], l: [190, 150, 40], r: [140, 110, 30] });
  prism(c, { head, a0: -3.5, a1: 3.5, hw: 6.5, z0: 0, z1: 4, top: R[4], l: R[3], r: R[1] });
  c.outline();
  const [x, y] = view(...rot(0, 0), 5); (lit ? c.glow : c.set).call(c, x, y, [255, 179, 71]);
  c.flush(g, fx, fy, eg);
}
