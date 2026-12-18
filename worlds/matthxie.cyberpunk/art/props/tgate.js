// The terminal's gates in its security fence. p.v & 1 = 0: the truck gate over the road into the yard, p.len tiles along the
// fence (p.dir 'x' or 'y'; default 4): a guard booth on each end tile, a canopy on posts over the lanes between, a red and
// white barrier arm and a signal light per lane, a scanner arch. p.v & 1 = 1: the freight rail gate, one tile: a portal over
// the elevated track (RAIL_Z) with a scanner beam. Pivot: the footprint's NORTH corner.
import { canvasOf } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, shadow, view, bar, boxExt, neonCell } from './_kit.js';
import { RAIL_Z } from '../movers/rail.js';

export const name = 'tgate';
export const frames = 1;
export const emissive = true;
const ROOF = 22, S = BODY.steel, C = BODY.concrete, RED = [255, 42, 58], GREEN = [60, 255, 120], WHITE = [226, 228, 240];
const rail = p => (((p && p.v) | 0) & 1) === 1;
const lenOf = p => (rail(p) ? 1 : Math.max(2, ((p && p.len) | 0) || 4));
const dims = p => ((p && p.dir) === 'y' ? [16, lenOf(p) * 16] : [lenOf(p) * 16, 16]);
export function extent(p, style) { const [W, H] = dims(p); return boxExt(-2, -2, W + 2, H + 2, -1, rail(p) ? RAIL_Z + 20 : ROOF + 10, 3); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const alongX = (p && p.dir) !== 'y', n = lenOf(p), L = n * 16, c = canvasOf(...extent(p, style));
  const w = (a, b, z = 0) => (alongX ? [a, b, z] : [b, a, z]);   // a along the fence, b across it (0..16)
  const on = (q, col, a = 255) => { const [x, y] = view(...q); (lit ? c.glow : c.set).call(c, x, y, lit ? col : col.map(k => k * 0.55), a); };
  if (rail(p)) {
    for (const a of [1, 15]) bar(c, w(a, 8, 0), w(a, 8, RAIL_Z + 14), 2, [S[3], S[1]]);
    bar(c, w(0, 8, RAIL_Z + 14), w(16, 8, RAIL_Z + 14), 3, [S[4], S[2], S[1]]);
    c.outline();
    for (let a = 3; a <= 13; a += 2) on(w(a, 8, RAIL_Z + 12), NEON.cyan);
    if (lit) for (let z = RAIL_Z + 11; z > RAIL_Z + 2; z--) on(w(8, 8, z), NEON.magenta, 70);
    on(w(1, 8, RAIL_Z + 16), RED); on(w(15, 8, RAIL_Z + 16), GREEN);
    c.flush(g, fx, fy, eg);
    return;
  }
  shadow(c, ...view(...w(L / 2, 8)), Math.round(L / 2), 6, 40);
  const booth = a0 => {
    const [bx, by] = w(a0 + 8, 8);
    box(c, bx, by, 5, 5, 0, 13, { top: C[3], l: C[2], r: C[1], deco: (f, a, b, z) => (f !== 'top' && z >= 5 && z <= 9 && Math.abs(f === 'l' ? a : b) < 3.5 ? neonCell(lit, [255, 214, 140]) : z === 0 ? C[0] : null) });
  };
  booth(0);
  for (const a of [14, L - 14]) for (const b of [2, 14]) bar(c, w(a, b, 0), w(a, b, ROOF), 2, [S[3], S[1]]);   // canopy posts
  // barrier arms across each lane (one per tile of road), down
  for (let i = 1; i < n - 1; i++) bar(c, w(i * 16 + 1, 12, 6), w(i * 16 + 15, 12, 6), 1, (k, tt) => (Math.floor(tt * 6) & 1 ? WHITE : RED));
  booth(L - 16);
  { const [cx, cy] = w(L / 2, 8); const [hx, hy] = alongX ? [L / 2 - 10, 8] : [8, L / 2 - 10];
    box(c, cx, cy, hx, hy, ROOF, ROOF + 3, { top: S[3], l: S[2], r: S[1], deco: (f, a, b, z) => (f !== 'top' && z === ROOF + 1 ? neonCell(lit, NEON.amber) : null) }); }
  c.outline();
  for (let i = 1; i < n - 1; i++) { on(w(i * 16 + 4, 14, ROOF - 2), i % 2 ? GREEN : RED); on(w(i * 16 + 12, 14, ROOF - 2), NEON.cyan, 200); }
  c.flush(g, fx, fy, eg);
}
