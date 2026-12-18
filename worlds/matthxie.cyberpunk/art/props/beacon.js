// A harbour light on a breakwater head: a round concrete head on the rubble, a striped light tower and a lantern, green on
// one side of the channel and red on the other (p.v & 1: 1 red). Pivot: the tile's NORTH corner.
import { canvasOf, hash01, ramp } from '../px.js';
import { BODY } from '../palette.js';
import { box, shadow, view, bar, boxExt } from './_kit.js';

export const name = 'beacon';
export const frames = 1;
export const emissive = true;
const ROCK = ramp('#4a4658'), C = BODY.concrete, TOP = 30, RED = [255, 50, 60], GREEN = [60, 255, 120], WHITE = [230, 232, 244];
export function extent(p, style) { return boxExt(-3, -3, 19, 19, -2, TOP + 8, 3); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const red = ((p && p.v) | 0) & 1, col = red ? RED : GREEN, c = canvasOf(...extent(p, style));
  for (let i = 0; i < 22; i++) {
    const a = hash01(red, i, 1) * Math.PI * 2, r = 6 + hash01(red, i, 2) * 3.5;
    box(c, 8 + Math.cos(a) * r, 8 + Math.sin(a) * r, 1.6, 1.6, 0, 2 + Math.round(hash01(red, i, 3) * 2), { top: ROCK[3], l: ROCK[2], r: ROCK[1] });
  }
  box(c, 8, 8, 6, 6, 0, 6, { top: C[3], l: C[2], r: C[1], deco: (f, a, b, z) => (z === 0 ? C[0] : null) });
  shadow(c, ...view(8, 8, 6), 4, 2, 50);
  box(c, 8, 8, 1.8, 1.8, 6, TOP, { top: WHITE, l: WHITE, r: [200, 202, 214], deco: (f, a, b, z) => (f !== 'top' && Math.floor((z - 6) / 5) % 2 ? (f === 'l' ? col : col.map(k => k * 0.7)) : null) });
  box(c, 8, 8, 2.6, 2.6, TOP, TOP + 1, { top: C[3], l: C[2], r: C[1] });
  c.outline();
  const [x, y] = view(8, 8, TOP + 3);
  for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) (lit ? c.glow : c.set).call(c, x + dx, y + dy, col);
  if (lit) for (const [dx, dy, a] of [[-2, 0, 120], [1, 0, 120], [0, -2, 120], [-1, 1, 90], [-3, -1, 50], [2, -1, 50], [0, -3, 60]]) c.glow(x + dx, y + dy, col, a);
  c.flush(g, fx, fy, eg);
}
