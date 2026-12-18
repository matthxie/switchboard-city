// Monorail station: a platform p.len tiles long (default 2) along p.dir ('x' or 'y') beside the elevated track, deck just under
// RAIL_Z, a glass canopy, a stair tower to the ground, a neon station sign and platform lights. The footprint is p.len x 2
// tiles; the track runs through the first tile row (across = 8) and the platform fills the second. p.v & 1 mirrors the sides.
// Pivot: the footprint's NORTH corner (like pad.js). The deck and canopy stay clear of the 6 px track beam.
import { canvasOf, hash01, lt } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, boxExt, vOf, accentOf, neonCell } from './_kit.js';
import { RAIL_Z } from '../movers/rail.js';

export const name = 'station';
export const frames = 1;
export const emissive = true;
const DECK0 = RAIL_Z - 5, DECK1 = RAIL_Z - 1, ROOF = RAIL_Z + 15;
const dims = p => { const L = Math.max(1, ((p && p.len) | 0) || 2) * 16; return (p && p.dir) === 'x' ? [L, 32] : [32, L]; };
export function extent(p, style) { const [W, L] = dims(p); return boxExt(0, 0, W, L, -1, ROOF + 12, 4); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const [W, L] = dims(p), alongX = W > L, len = alongX ? W : L, c = canvasOf(...extent(p, style)), R = BODY.concrete, S = BODY.steel;
  const mir = vOf(p) & 1, [b0, b1] = mir ? [2, 20] : [12, 30], bc = (b0 + b1) / 2, hb = (b1 - b0) / 2, far = mir ? b0 : b1, neon = accentOf(p, style, 1);
  // bx: a box from local (a0..a1 along, c0..c1 across); deco gets absolute local coordinates (along, across)
  const bx = (a0, a1, c0, c1, z0, z1, o) => {
    const [cx, cy, hx, hy] = alongX ? [(a0 + a1) / 2, (c0 + c1) / 2, (a1 - a0) / 2, (c1 - c0) / 2] : [(c0 + c1) / 2, (a0 + a1) / 2, (c1 - c0) / 2, (a1 - a0) / 2];
    const d = o.deco; box(c, cx, cy, hx, hy, z0, z1, { ...o, deco: d && ((f, a, b, z, col) => (alongX ? d(f, a + cx, b + cy, z, col) : d(f, b + cy, a + cx, z, col))) });
  };
  shadow(c, 0, 17, 20, 8, 50);
  bx(1, len - 1, b0, b1, DECK0, DECK1, { ...solid(R), deco: (f, a, b, z) => {
    if (f === 'top') return Math.abs(b - (mir ? b1 : b0)) < 1.6 ? [232, 190, 52] : (Math.floor(a / 6) % 2 === 0 && Math.abs(b - bc) < hb - 3 && Math.abs(b - bc) > hb - 4) ? R[4] : null;   // yellow edge line
    return z === DECK1 - 1 ? neonCell(lit, neon) : z === DECK0 ? R[0] : null;
  } });
  for (const a of [2.5, len - 2.5]) for (const cc of [b0 + 2, b1 - 2]) bx(a - 1.5, a + 1.5, cc - 1.5, cc + 1.5, 0, DECK0, solid(S));   // legs
  const sa = len - 8, sw = 5;                                                              // stair tower at the far end, outside edge
  bx(sa - 4, sa + 4, far - (mir ? -1 : 11), far + (mir ? 11 : 1), 0, DECK1, { ...solid(R), deco: (f, a, b, z) => {
    if (f === 'top') return null;
    const u = f === 'l' ? a : b;
    return ((z + Math.floor(u * 1.5)) % 7 === 0 ? R[4] : z < 3 && Math.abs(u - sa) < 2 ? R[0] : null);   // stair flights
  } });
  for (const a of [1.5, len / 2, len - 1.5]) bx(a - 0.6, a + 0.6, far - 0.6, far + 0.6, DECK1, ROOF, { ...solid(S) });   // canopy posts
  const glass = { col: [110, 190, 215], a: 120 };
  bx(0.5, len - 0.5, mir ? b0 - 1 : b0 + 1, mir ? b1 - 1 : b1 + 1, ROOF, ROOF + 1, { top: glass, l: S[3], r: S[1], deco: (f, a) => (f !== 'top' ? S[3] : Math.floor(a / 8) % 2 ? null : { col: [150, 220, 240], a: 140 }) });
  if (lit) for (let a = 4; a < len; a += 6) { const [cx, cy] = alongX ? [a, bc] : [bc, a]; for (let z = ROOF - 1; z >= DECK1 + 3; z -= 3) { const dz = ROOF - z; c.glow(Math.round(cx - cy), Math.round((cx + cy) / 2 - z), NEON.white, Math.max(10, 70 - dz * 5)); } }
  const sgn = ROOF + 3;                                                                    // neon sign board above the canopy end
  bx(2, 14, bc - 0.8, bc + 0.8, sgn, sgn + 7, { l: S[2], r: S[1], top: S[3], deco: (f, a, b, z) => (f === 'top' ? null : z === sgn || z === sgn + 6 || ((z === sgn + 3) && hash01(vOf(p), Math.floor(a)) > 0.25) ? neonCell(lit, neon) : z === sgn + 4 ? neonCell(lit, lt(neon, 0.4), 160) : null) });
  c.outline();
  c.flush(g, fx, fy, eg);
}
