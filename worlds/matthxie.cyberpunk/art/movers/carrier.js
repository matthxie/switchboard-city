// A straddle carrier: four legs on wheels round a container it carries, a frame on top and a cab at the front, an amber
// beacon. ~1 tile long along its heading (p.head 'E'|'S'|'W'|'N'). Pivot: the ground under its middle.
import { canvasOf, ramp } from '../px.js';
import { prism, rotOf, view, shadow, bar, boxExt } from '../props/_kit.js';

export const name = 'carrier';
export const frames = 1;
export const emissive = true;
const HEADS = ['E', 'S', 'W', 'N'], BODY = ramp('#c8a030'), LOADS = ['#3f7284', '#a8503c', '#4a7a58', '#6a5a8c'].map(ramp), TOP = 15;
export function extent(p, style) { return boxExt(-10, -10, 10, 10, -1, TOP + 5, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const head = HEADS.includes(p && p.head) ? p.head : 'E', rot = rotOf(head), L = LOADS[((p && p.car) | 0) % LOADS.length], c = canvasOf(...extent(p, style));
  const pt = (a, b, z) => [...rot(a, b), z];
  shadow(c, ...view(0, 0), 8, 4, 55);
  const legs = [[-6, -4], [6, -4], [-6, 4], [6, 4]].map(([a, b]) => pt(a, b, 0)).sort((q, r) => (q[0] + q[1]) - (r[0] + r[1]));
  const far = legs.slice(0, 2), near = legs.slice(2);
  for (const q of far) bar(c, q, [q[0], q[1], TOP], 1, [BODY[1]]);
  prism(c, { head, a0: -5.5, a1: 5.5, hw: 2.8, z0: 3, z1: 8, top: L[3], l: L[2], r: L[1], deco: (f, a, b, z) => (z === 3 ? L[0] : Math.floor(a + 9) % 2 ? null : L[1]) });
  for (const q of near) bar(c, q, [q[0], q[1], TOP], 2, [BODY[3], BODY[1]]);
  for (const b of [-4, 4]) prism(c, { head, a0: -7, a1: 7, hw: 0.9, off: rot(0, b), z0: TOP - 2, z1: TOP, top: BODY[4], l: BODY[3], r: BODY[1] });
  prism(c, { head, a0: 4, a1: 7.5, hw: 3.2, z0: TOP, z1: TOP + 3, top: BODY[3], l: [40, 60, 90], r: [30, 44, 70] });
  for (const q of legs) { const [x, y] = view(...q); c.rect(x - 1, y - 1, 2, 2, [24, 22, 30]); }
  c.outline();
  const [bx, by] = view(...pt(5.5, 0, TOP + 4));
  (lit ? c.glow : c.set).call(c, bx, by, [255, 179, 71]);
  if (lit) { c.glow(bx, by - 1, [255, 179, 71], 110); const [hx, hy] = view(...pt(8.5, 0, 2)); c.glow(hx, hy, [242, 240, 255], 140); }
  c.flush(g, fx, fy, eg);
}
