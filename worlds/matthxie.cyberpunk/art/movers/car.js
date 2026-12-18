// A small hover car for road traffic, ~0.6 tile long. Pivot: the road surface under the car centre; it floats 2 px above.
// p: { head: 'E'|'S'|'W'|'N', car: index, v?: body colour index }. White headlights at the front, red tail lights at the back.
import { canvasOf, ramp, lt } from '../px.js';
import { BODY } from '../palette.js';
import { prism, rotOf, view, shadow, boxExt } from '../props/_kit.js';

export const name = 'car';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return boxExt(-9, -9, 9, 9, -1, 10, 3); }
const HEADS = ['E', 'S', 'W', 'N'], BODIES = ['#7a3a8c', '#2f6f8f', '#b0b4c8', '#b2432f', '#2f7a5c', '#c28a2e'].map(ramp);
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const head = HEADS.includes(p && p.head) ? p.head : 'E', rot = rotOf(head), i = Math.abs(((p && p.v) ?? (p && p.car)) | 0), R = BODIES[i % BODIES.length], G = BODY.glass;
  const c = canvasOf(...extent(p, style)), Z = 2;
  const pt = (a, b, z) => view(...rot(a, b), z);
  shadow(c, ...pt(0, 0, 0), 7, 3, 60);
  if (lit) for (const [a, b] of [[-3, -1.5], [3, 1.5], [-3, 1.5], [3, -1.5]]) c.glow(...pt(a, b, 1), [0, 229, 255], 90);   // under-glow
  prism(c, { head, a0: -5, a1: 5, hw: a => (a > 3 ? 2.3 - (a - 3) * 0.3 : 2.6), z0: Z, z1: Z + 3, top: R[3], l: R[2], r: R[1],
    deco: (f, a, b, z) => (z === Z ? R[0] : f === 'top' && Math.abs(b) < 0.5 ? R[4] : null) });
  prism(c, { head, a0: -3, a1: 1.5, hw: 1.9, z0: Z + 3, z1: Z + 5, top: R[3], l: G[3], r: G[1], deco: (f, a, b, z, col) => (f !== 'top' && z === Z + 3 ? G[2] : null) });
  const lamp = (a, col, b) => { const [x, y] = pt(a, b, Z + 2); (lit ? c.glow : c.set).call(c, x, y, col); };
  lamp(5, [242, 240, 255], -1.4); lamp(5, [242, 240, 255], 1.4);
  lamp(-5, [255, 42, 58], -1.4); lamp(-5, [255, 42, 58], 1.4);
  c.outline();
  if (lit) for (const b of [-1.4, 1.4]) for (let k = 1; k <= 3; k++) c.glow(...pt(5 + k * 1.5, b, Z + 1), [242, 240, 255], 70 - k * 18);
  c.flush(g, fx, fy, eg);
}
