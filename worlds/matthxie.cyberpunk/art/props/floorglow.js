// Floor glow: a flat neon floor marker or grate on the ground (a decal, 2 px high). Replaces flower decals.
import { canvasOf, lt, dk } from '../px.js';
import { BODY } from '../palette.js';
import { box, vOf, accentOf, neonCell } from './_kit.js';

export const name = 'floorglow';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-20, -10, 20, 12]; }
// shapes in the tile's world plane: (a, b) -> 0 none, 1 neon, 2 slat
const SHAPES = [
  (a, b) => { const r = Math.hypot(a, b); return r > 5 && r < 6.8 ? 1 : r < 1.8 ? 1 : 0; },                                     // ring
  (a, b) => { const d = (a + b) * 0.5; return (Math.abs(b) <= 5 && Math.abs(a - Math.abs(b) * 0.9 + 2.5) < 1.4) ? 1 : 0; },       // chevron
  (a, b) => (Math.abs(a) <= 1.2 && Math.abs(b) <= 6) || (Math.abs(b) <= 1.2 && Math.abs(a) <= 6) ? 1 : 0,                         // plus
  (a, b) => ((Math.floor(a + 8) % 3 === 0) ? 1 : 2),                                                                              // grate
];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), k = v % 4, col = accentOf(p, style, 2), neon = neonCell(lit, col), shape = SHAPES[k], R = BODY.asphalt, c = canvasOf(...extent(p, style));
  const edge = (a, b) => Math.abs(a) > 6.6 || Math.abs(b) > 6.6;
  box(c, 0, 0, 7, 7, 0, 2, {
    top: R[2], l: R[1], r: R[0], deco: (f, a, b, z) => {
      if (f !== 'top') return z === 0 && f === 'l' ? R[0] : null;
      if (edge(a, b)) return neon;
      const s = shape(a, b);
      return s === 1 ? neon : s === 2 ? R[0] : null;
    },
  });
  c.outline(0.4);
  c.flush(g, fx, fy, eg);
}
