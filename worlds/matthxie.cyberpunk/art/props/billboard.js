// Holo billboard: a pole with a flat translucent panel and a bright pictogram. Replaces scarecrows, statues, maypoles.
import { canvasOf, lt } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, vOf, accentOf, planeX, planeY, neonCell } from './_kit.js';

export const name = 'billboard';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-24, -66, 24, 12]; }
const W = 24, H = 18, z0 = 28;
// pictograms on a W x H grid: (u, k) -> bool; k counts up
const ICONS = [
  (u, k) => { const x = u - 12, y = k - 9; return x >= -4 && x <= 5 && Math.abs(y) <= (5 - x) * 0.9 + 0.4 && Math.abs(y) <= 6; },        // play triangle
  (u, k) => { const d = Math.hypot(u - 12, k - 9); return (d <= 6.5 && d >= 4) || d <= 1.6; },                                            // ring + dot
  (u, k) => { const x = u - 12, y = k - 9; return Math.abs(x) + Math.abs(y) * 1.5 <= 7 && Math.abs(x) + Math.abs(y) * 1.5 >= 4 || (Math.abs(x) <= 1 && Math.abs(y) <= 1); }, // diamond
  (u, k) => { const x = u - 12, y = k - 9; return (y > 0 && Math.abs(x - (y - 1) * 0.5) <= 1.6 && y <= 7) || (y <= 0 && Math.abs(x + (-y) * 0.5) <= 1.6 && y >= -7) || (Math.abs(y) <= 1 && Math.abs(x) <= 4); }, // bolt-ish
];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), col = accentOf(p, style, 1), S = BODY.steel, c = canvasOf(...extent(p, style));
  const faceY = p && p.dir ? p.dir === 'x' : (v & 8) === 0, icon = ICONS[v % ICONS.length];
  shadow(c, 0, 1, 11, 4);
  box(c, 0, 0, 5, 5, 0, 3, solid(BODY.concrete));
  box(c, 0, 0, 1, 1, 3, z0 + 3, solid(S));
  const hw = W / 2;
  // brackets under the panel
  for (const dx of [-5, 5]) if (faceY) box(c, dx, 0, 1, 1, z0 - 3, z0, solid(S)); else box(c, 0, dx, 1, 1, z0 - 3, z0, solid(S));
  c.outline();
  const cell = (u, k) => {
    const rim = u === 0 || u === W - 1 || k === 0 || k === H - 1;
    const corner = (u < 2 || u > W - 3) && (k < 2 || k > H - 3);
    if (rim) return corner ? neonCell(lit, lt(col, 0.4), 255) : neonCell(lit, col, 215);
    if (icon(u, k)) return neonCell(lit, lt(col, 0.55), 255);
    return neonCell(lit, col, k & 1 ? 40 : 78);
  };
  if (faceY) planeY(c, -hw, -hw + W - 1, 0, z0, z0 + H, cell); else planeX(c, -hw, -hw + W - 1, 0, z0, z0 + H, cell);
  c.flush(g, fx, fy, eg);
}
