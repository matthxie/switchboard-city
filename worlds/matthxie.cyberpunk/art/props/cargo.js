// Cargo: stacked cargo pods / crates with small status lights. Replaces barrels, crates, carts.
import { canvasOf, hash01, lt, dk, ramp } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, vOf, accentOf, neonCell } from './_kit.js';

export const name = 'cargo';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-22, -36, 22, 12]; }
// layouts: pods as [cx, cy, hx, hy, z0, z1]
const LAYOUTS = [
  [[0, 0, 6, 5, 0, 9], [0, 0, 5, 4, 9, 16]],
  [[-4, -5, 4, 4, 0, 9], [-4, 5, 4, 4, 0, 9], [-4, 0, 4, 4, 9, 15]],
  [[-5, -5, 4, 4, 0, 8], [5, -5, 4, 4, 0, 8], [-5, 5, 4, 4, 0, 8], [5, 5, 4, 4, 0, 8], [0, 0, 4, 4, 8, 14]],
  [[0, 0, 4, 4, 0, 8], [0, 0, 4, 4, 8, 16], [0, 0, 3, 3, 16, 22]],
];
const PODS = [BODY.steel, BODY.teal, BODY.plum, BODY.slate];
const LIGHTS = [[0, 255, 200], [255, 47, 90], [255, 179, 71], [198, 255, 61]];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), k = v % 4, col = accentOf(p, style, 1), neon = neonCell(lit, col), c = canvasOf(...extent(p, style));
  shadow(c, 0, 2, 16, 6);
  const pods = LAYOUTS[k].map((d, i) => ({ d, i })).sort((a, b) => (a.d[0] + a.d[1]) - (b.d[0] + b.d[1]) || a.d[4] - b.d[4]);
  for (const { d: [cx, cy, hx, hy, z0, z1], i } of pods) {
    const R = PODS[(v + i) % 4], lc = LIGHTS[Math.floor(hash01(v, i, 3) * 4)], mid = Math.floor((z0 + z1) / 2);
    box(c, cx, cy, hx, hy, z0, z1, {
      ...solid(R), deco: (f, a, b, z) => {
        if (f === 'top') return Math.abs(a - cx) < hx - 2 && Math.abs(b) < hy - 2 && Math.abs(Math.abs(a - cx) - (hx - 2)) < 0.6 ? R[1] : null;
        if (z === z0 + 1 || z === z1 - 2) return f === 'l' ? R[3] : R[2];
        if (z === mid && f === 'l' && Math.abs(a - cx) < hx - 1) return neon;
        if (f === 'l' && Math.abs(a - (cx - hx + 1.5)) < 0.6 && z === mid + 1) return { col: lc, glow: lit, a: 255 };
        return null;
      },
    });
  }
  c.outline();
  c.flush(g, fx, fy, eg);
}
