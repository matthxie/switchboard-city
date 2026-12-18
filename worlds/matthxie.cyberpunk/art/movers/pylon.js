// A cantilever pylon beside the monorail where the beam spans a road: a column on clear ground and an arm under the beam
// of the next tile. Pivot: the tile centre on the ground. p.v: the heading to the track tile (monorail.js DIRS: 0 E, 2 S,
// 4 W, 6 N).
import { canvasOf } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, boxExt } from '../props/_kit.js';
import { BEAM_BOT } from './rail.js';

export const name = 'pylon';
export const frames = 1;
export const emissive = true;
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export function extent(p, style) { return boxExt(-22, -22, 22, 22, -1, BEAM_BOT + 1, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const q = (((p && p.v) | 0) >> 1) & 3, dx = DX[q], dy = DY[q], c = canvasOf(...extent(p, style)), R = BODY.concrete;
  const top = BEAM_BOT - 1, arm = { ...solid(R), deco: (f, a, b, z) => (z === top - 3 ? R[0] : null) };
  const column = () => {
    box(c, 0, 0, 4, 4, 0, 2, solid(R));
    box(c, 0, 0, 2.4, 2.4, 2, top, { ...solid(R), deco: (f, a, b, z) => (z % 8 === 0 ? R[0] : f === 'l' && z % 16 === 4 && lit ? { col: NEON.white, glow: true, a: 90 } : null) });
  };
  // the arm reaches from the column top to under the track tile's centre, with a short pad there
  const armBox = () => box(c, dx * 8, dy * 8, dx ? 9 : 2, dy ? 9 : 2, top - 3, top, arm);
  shadow(c, 0, 1, 10, 4);
  // back to front: what lies further from the viewer (smaller x + y) first
  if (dx + dy < 0) { armBox(); column(); } else { column(); armBox(); }
  c.outline();
  c.flush(g, fx, fy, eg);
}
