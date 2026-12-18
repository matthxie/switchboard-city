// One tile of the elevated monorail beam (monorail.js lays them). Pivot: the tile centre on the ground. The beam's top is
// RAIL_Z above the ground: a 6 px concrete beam with a neon strip on its sides, curved as the quadratic B-spline of the
// line's tile centres: from the middle of the edge (or corner) shared with the previous tile to the one shared with the
// next, with the tile centre as the control point, so the pieces join without a kink.
// p.v: bits 0-3 the heading to the previous tile, bits 4-7 to the next (monorail.js DIRS: 0 E .. 7 NE; 8 none: the line
// ends at the centre with a buffer stop), bit 8 a pylon down to the ground under the beam.
import { canvasOf } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid as solidOf, shadow, accentOf, neonCell, boxExt } from '../props/_kit.js';
import { solid, nearest } from './_solid.js';

export const name = 'rail';
export const frames = 1;
export const emissive = true;
export const RAIL_Z = 68;
export const BEAM_TOP = RAIL_Z + 1, BEAM_BOT = RAIL_Z - 4;     // a 5 px beam: its top surface is at RAIL_Z
const HW = 3, DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
export function extent(p, style) { return boxExt(-12, -12, 12, 12, -1, RAIL_Z + 2, 2); }

/** The curve of a piece in local world px: { pts, A, B, ta, tb } (ta, tb: the tangents at its ends, null at a stop). */
export function curveOf(v) {
  const i = v & 15, o = (v >> 4) & 15;
  const A = i < 8 ? [DIRS[i][0] * 8, DIRS[i][1] * 8] : [0, 0], B = o < 8 ? [DIRS[o][0] * 8, DIRS[o][1] * 8] : [0, 0];
  const pts = [];
  for (let k = 0; k <= 16; k++) { const t = k / 16, u = 1 - t; pts.push([u * u * A[0] + t * t * B[0], u * u * A[1] + t * t * B[1]]); }
  const unit = ([x, y]) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const dirA = unit(i < 8 ? [-A[0], -A[1]] : B), dirB = unit(o < 8 ? B : [-A[0], -A[1]]);
  return { pts, A, B, ta: i < 8 ? dirA : null, tb: o < 8 ? dirB : null, dirA, dirB };
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = (p && p.v | 0) || 0, c = canvasOf(...extent(p, style)), R = BODY.concrete, neon = neonCell(lit, accentOf({ v: 1 }, style));
  const { pts, A, B, ta, tb, dirA, dirB } = curveOf(v);
  // the beam beyond each joint (the neighbour's piece) counts as beam for the side faces: a joint shows no face
  const ext = [...(ta ? [[A[0] - ta[0] * 8, A[1] - ta[1] * 8]] : []), ...pts, ...(tb ? [[B[0] + tb[0] * 8, B[1] + tb[1] * 8]] : [])];
  const at = (x, y) => {
    if ((x - A[0]) * dirA[0] + (y - A[1]) * dirA[1] < 0 || (x - B[0]) * dirB[0] + (y - B[1]) * dirB[1] > 0) return null;
    const [d, s] = nearest(pts, x, y);
    return d <= HW ? [s, d] : null;
  };
  const outer = (x, y) => nearest(ext, x, y)[0] <= HW;
  const mid = pts[8];
  if (v & 256) {
    const [mx, my] = [Math.round(mid[0]), Math.round(mid[1])];
    shadow(c, mx - my, Math.round((mx + my) / 2) + 1, 12, 5);
    box(c, mx, my, 4, 4, 0, 2, solidOf(R));
    box(c, mx, my, 2.2, 2.2, 2, BEAM_BOT - 3, { ...solidOf(R), deco: (f, a, b, z) => (z % 8 === 0 ? R[0] : f === 'l' && z % 16 === 4 && lit ? { col: NEON.white, glow: true, a: 90 } : null) });
    box(c, mx, my, 4, 4, BEAM_BOT - 3, BEAM_BOT, solidOf(R));
  }
  solid(c, { box: [-12, -12, 12, 12], at, outer, z0: BEAM_BOT, z1: BEAM_TOP, top: R[3], l: R[2], r: R[1],
    deco: (f, s, d, z) => (f === 'top' ? (d < 0.6 ? R[2] : null) : z === RAIL_Z - 2 ? neon : z === BEAM_BOT ? R[0] : null) });
  // a buffer stop at an end of the line
  if ((v & 15) === 8 || ((v >> 4) & 15) === 8) {
    const e = (v & 15) === 8 ? A : B, dir = (v & 15) === 8 ? dirA : [-dirB[0], -dirB[1]];
    const sx = e[0] + dir[0] * 1.5, sy = e[1] + dir[1] * 1.5;
    box(c, sx, sy, 2, 2, BEAM_TOP, BEAM_TOP + 3, { top: [232, 190, 52], l: [190, 150, 40], r: [150, 112, 30] });
  }
  c.outline();
  c.flush(g, fx, fy, eg);
}
