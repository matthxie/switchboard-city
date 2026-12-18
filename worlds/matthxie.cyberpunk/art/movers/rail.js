// One tile of elevated monorail track. Pivot: the tile centre on the ground. The deck top is RAIL_Z above the ground; a 6 px
// concrete beam with a neon strip on its side runs from the centre to each connected side. p.v: N 1, E 2, S 4, W 8, and
// 16 for a support pillar down to the ground.
import { canvasOf } from '../px.js';
import { BODY } from '../palette.js';
import { box, solid, shadow, accentOf, neonCell, boxExt, vOf } from '../props/_kit.js';

export const name = 'rail';
export const frames = 1;
export const emissive = true;
export const RAIL_Z = 34;
const BEAM_TOP = RAIL_Z + 1, BEAM_BOT = RAIL_Z - 4;     // a 5 px beam: its top surface is at RAIL_Z
export function extent(p, style) { return boxExt(-9, -9, 9, 9, -1, RAIL_Z + 2, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const m = (p && p.v | 0) & 31, c = canvasOf(...extent(p, style)), R = BODY.concrete, neon = neonCell(lit, accentOf({ v: 1 }, style));
  const deco = (f, a, b, z) => (z === RAIL_Z - 2 && f !== 'top' ? neon : f === 'top' && (Math.abs(a) < 0.6 || Math.abs(b) < 0.6) ? null : z === BEAM_BOT ? R[0] : null);
  const beam = (cx, cy, hx, hy) => box(c, cx, cy, hx, hy, BEAM_BOT, BEAM_TOP, { ...solid(R), deco });
  if (m & 16) {
    shadow(c, 0, 1, 12, 5);
    box(c, 0, 0, 4, 4, 0, 2, solid(R));
    box(c, 0, 0, 2.2, 2.2, 2, BEAM_BOT, { ...solid(R), deco: (f, a, b, z) => (z % 8 === 0 ? R[0] : null) });
    box(c, 0, 0, 4, 4, BEAM_BOT - 3, BEAM_BOT, solid(R));
  }
  if (m & 1) beam(0, -4, 3, 4);        // N
  if (m & 8) beam(-4, 0, 4, 3);        // W
  beam(0, 0, 3, 3);                    // joint
  if (m & 2) beam(4, 0, 4, 3);         // E
  if (m & 4) beam(0, 4, 3, 4);         // S
  c.outline();
  c.flush(g, fx, fy, eg);
}
