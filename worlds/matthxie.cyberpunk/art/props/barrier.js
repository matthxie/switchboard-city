// Barrier: a low concrete jersey barrier with a thin neon strip, running p.len tiles along p.dir. Replaces fences, hedges, railings.
// Same run as railing.js: from the first tile's near border (s = -8) for len tiles along +x (dir 'x') or +y (dir 'y').
import { canvasOf, lt, dk } from '../px.js';
import { BODY } from '../palette.js';
import { box, solid, vOf, accentOf, neonCell, boxExt } from './_kit.js';

export const name = 'barrier';
export const frames = 1;
export const emissive = true;
const lenOf = p => Math.max(1, (p && p.len | 0) || 1);
const run = p => { const L = lenOf(p) * 16; return p && p.dir === 'y' ? [-3, -8, 3, L - 8] : [-8, -3, L - 8, 3]; };
export function extent(p, style) { const [a, b, c, d] = run(p); return boxExt(a, b, c, d, 0, 11, 3); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), dirY = p && p.dir === 'y', L = lenOf(p) * 16, col = accentOf(p, style, 5), neon = neonCell(lit, col), R = BODY.concrete;
  const c = canvasOf(...extent(p, style));
  const cx = dirY ? 0 : L / 2 - 8, cy = dirY ? L / 2 - 8 : 0, hl = L / 2;
  const pos = (a, b) => (dirY ? b + cy : a + cx);          // run position s of a local point
  const deco = (f, a, b, z) => {
    const s = pos(a, b), seam = ((s + 8) % 16 + 16) % 16 < 1;
    if (f === 'top') return seam ? R[0] : null;
    if (z === 6 && f !== 'top') return neon;
    if (seam) return R[0];
    if (z === 8 && ((Math.floor((s + 80) / 3) & 1) === 0)) return v & 1 ? [255, 179, 71] : lt(col, 0.1);   // hazard chevron blocks
    if (z === 8) return R[0];
    return null;
  };
  // wide foot, narrower body: two stacked boxes
  const mk = (hw, z0, z1) => (dirY ? box(c, cx, cy, hw, hl, z0, z1, { ...solid(R), deco }) : box(c, cx, cy, hl, hw, z0, z1, { ...solid(R), deco }));
  mk(3, 0, 4); mk(2, 4, 9);
  c.outline();
  c.flush(g, fx, fy, eg);
}
