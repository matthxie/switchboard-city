// Terminal paving: one tile of the container yard's floor, with its painted marking. p.v & 7: 0 plain slabs, 1 a lane along
// the quay (dashed white centre line, cyan studs at night), 2 a lane across it (between the container blocks), 3 a crossing,
// 4 a crane rail along the quay, 5 a carrier stand (a yellow box under a crane), 6 a block pad (white slot lines); p.v & 8:
// a hazard band on the seaward edge. p.dir: the quay's axis ('x' or 'y'); p.v & 16: the seaward side is the low end of the
// across axis (else the high end). Pivot: the tile's NORTH corner. A floor decal: it clears the countryside under it.
import { canvasOf, hash01, lt, dk, ramp } from '../px.js';
import { NEON } from '../palette.js';
import { topFill, boxExt } from './_kit.js';

export const name = 'yard';
export const frames = 1;
export const emissive = true;
const PAVE = ramp('#34313f'), WHITE = [214, 216, 228], YEL = [222, 184, 52], BLK = [30, 28, 38], RAIL = [150, 160, 182];
export function extent(p, style) { return boxExt(0, 0, 16, 16, -1, 1, 1); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = (p && p.v) | 0, kind = v & 7, alongX = (p && p.dir) !== 'y', c = canvasOf(...extent(p, style));
  const seaLow = !!(v & 16);
  topFill(c, 0, 0, 16, 16, 0, (x, y, wx, wy) => {
    const a = alongX ? wx : wy, b = alongX ? wy : wx;           // a along the quay, b across (0..16)
    const sea = seaLow ? b : 16 - b;                             // distance from the seaward edge
    let col = hash01(x, y, 3) > 0.9 ? PAVE[1] : PAVE[2];
    if (a < 0.6 || b < 0.6) col = dk(PAVE[2], 0.18);             // slab joints at the tile edges
    if ((kind === 1 || kind === 3) && Math.abs(b - 8) < 0.7 && Math.floor(a / 4) % 2 === 0) col = WHITE;
    if ((kind === 2 || kind === 3) && Math.abs(a - 8) < 0.7 && Math.floor(b / 4) % 2 === 0) col = WHITE;
    if (kind === 1 && (Math.abs(b - 1.6) < 0.5 || Math.abs(b - 14.4) < 0.5)) col = lt(PAVE[2], 0.12);
    if (kind === 4 && (Math.abs(b - 8) < 0.9)) col = Math.abs(b - 8) < 0.35 ? lt(RAIL, 0.3) : RAIL;
    if (kind === 4 && Math.abs(b - 8) < 2.2 && Math.abs(b - 8) >= 0.9) col = dk(PAVE[2], 0.25);
    if (kind === 5 && (Math.abs(a - 2) < 0.6 || Math.abs(a - 14) < 0.6 || Math.abs(b - 2) < 0.6 || Math.abs(b - 14) < 0.6) && a > 1.4 && a < 14.6 && b > 1.4 && b < 14.6) col = YEL;
    if (kind === 6 && (Math.abs(b - 1) < 0.5 || Math.abs(b - 15) < 0.5 || Math.abs(a % 8 - 0.5) < 0.5)) col = lt(PAVE[2], 0.16);
    if (v & 8 && sea < 2.2) col = Math.floor((a + sea) / 2) % 2 ? YEL : BLK;
    c.set(x, y, col);
  });
  // night: studs in the lanes, a lamp line along the rail
  const on = (wx, wy, col, a = 255) => { const ax = alongX ? wx : wy, bx = alongX ? wy : wx; const x = Math.round(ax - bx), y = Math.round((ax + bx) / 2); (lit ? c.glow : c.set).call(c, x, y, lit ? col : dk(col, 0.35), a); };
  if (kind === 1 || kind === 3) { on(4, 2, NEON.cyan, 200); on(12, 14, NEON.cyan, 200); }
  if (kind === 2) { on(2, 4, NEON.cyan, 200); on(14, 12, NEON.cyan, 200); }
  if (kind === 4) on(8, 8, NEON.amber, 180);
  c.flush(g, fx, fy, eg);
}
