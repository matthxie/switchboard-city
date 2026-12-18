// A hover truck hauling a container: a cab and a flat trailer, ~1.2 tiles long along its heading (p.head), floating 2 px up,
// head and tail lights. Pivot: the road surface under its middle.
import { canvasOf, ramp } from '../px.js';
import { prism, rotOf, view, shadow, boxExt } from '../props/_kit.js';

export const name = 'truck';
export const frames = 1;
export const emissive = true;
const HEADS = ['E', 'S', 'W', 'N'], CAB = ramp('#2f6f8f'), LOADS = ['#a8503c', '#b8923a', '#4a7a58', '#6a5a8c'].map(ramp), Z = 2;
export function extent(p, style) { return boxExt(-12, -12, 12, 12, -1, 14, 3); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const head = HEADS.includes(p && p.head) ? p.head : 'E', rot = rotOf(head), L = LOADS[((p && p.car) | 0) % LOADS.length], c = canvasOf(...extent(p, style));
  const pt = (a, b, z) => view(...rot(a, b), z);
  shadow(c, ...pt(0, 0, 0), 10, 4, 60);
  if (lit) for (const [a, b] of [[-7, -2], [7, 2], [-7, 2], [7, -2]]) c.glow(...pt(a, b, 1), [255, 43, 214], 80);
  prism(c, { head, a0: -9, a1: 5, hw: 2.8, z0: Z, z1: Z + 2, top: [70, 74, 92], l: [56, 60, 76], r: [40, 42, 56] });
  prism(c, { head, a0: -8.5, a1: 3.5, hw: 2.6, z0: Z + 2, z1: Z + 7, top: L[3], l: L[2], r: L[1], deco: (f, a, b, z) => (Math.floor(a + 20) % 2 ? null : L[1]) });
  prism(c, { head, a0: 5.5, a1: 9.5, hw: a => (a > 8 ? 2.6 - (a - 8) * 0.4 : 2.8), z0: Z, z1: Z + 7, top: CAB[3], l: CAB[2], r: CAB[1], deco: (f, a, b, z) => (f !== 'top' && z >= Z + 4 && a > 7.5 ? [30, 44, 70] : null) });
  c.outline();
  const lamp = (a, b, col) => { const [x, y] = pt(a, b, Z + 2); (lit ? c.glow : c.set).call(c, x, y, col); };
  lamp(9.5, -1.6, [242, 240, 255]); lamp(9.5, 1.6, [242, 240, 255]); lamp(-9, -1.8, [255, 42, 58]); lamp(-9, 1.8, [255, 42, 58]);
  c.flush(g, fx, fy, eg);
}
