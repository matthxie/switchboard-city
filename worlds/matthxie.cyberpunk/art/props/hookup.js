// A berth's hookup on the quay: a shore power cabinet (cyan socket) and a fuel riser (amber valve), 3 tiles inland of the bay
// it serves, under its crane. The lines to a moored hull are the berth art's (bay.js): they come and go with the hull.
// Pivot: the tile's NORTH corner.
import { canvasOf, ramp } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, shadow, view, boxExt, neonCell } from './_kit.js';

export const name = 'hookup';
export const frames = 1;
export const emissive = true;
const FUEL = ramp('#8a5a2a');
export function extent(p, style) { return boxExt(0, 0, 16, 16, -1, 12, 2); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const c = canvasOf(...extent(p, style)), S = BODY.steel;
  shadow(c, ...view(8, 8), 6, 3, 50);
  box(c, 6, 8, 2.5, 3, 0, 9, { top: S[3], l: S[2], r: S[1], deco: (f, a, b, z) => (f === 'l' && z >= 5 && z <= 6 && Math.abs(a) < 1.2 ? neonCell(lit, NEON.cyan) : z === 0 ? S[0] : null) });
  box(c, 11, 8, 1.2, 1.2, 0, 7, { top: FUEL[3], l: FUEL[2], r: FUEL[1] });
  c.outline();
  const [x, y] = view(11, 8, 8); (lit ? c.glow : c.set).call(c, x, y, NEON.amber);
  c.flush(g, fx, fy, eg);
}
