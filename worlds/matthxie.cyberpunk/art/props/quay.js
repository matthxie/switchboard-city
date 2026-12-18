// Quay: a lit harbour edge tile. Same geometry as seawall.js (top diamond, DROP, S and E faces, N and W lips) so the two join
// seamlessly. Adds a painted yellow edge line and chevrons on the apron, a bollard on some tiles and cyan/white edge lights on
// the water side. p.v: water-side bitmask (N 1, E 2, S 4, W 8). Pivot: the tile centre, like seawall.js.
import { canvasOf, hash01, lt, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { DROP } from './seawall.js';

export const name = 'quay';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-19, -10, 20, 8 + DROP + 4]; }
const R = BODY.concrete, S = BODY.steel, YEL = [232, 190, 52], WHITE = [226, 228, 240];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const m = ((p && p.v) | 0) & 15, X = (p && p.x) | 0, Y = (p && p.y) | 0, c = canvasOf(...extent(p, style));
  const h = DROP + (hash01(m, X, Y) > 0.5 ? 1 : 0) - 1, bollard = hash01(m, X, Y, 11) < 0.4;
  const on = (x, y, col, a = 255) => (lit ? c.glow(x, y, col, a) : c.set(x, y, dk(col, 0.2), a));
  for (let y = -8; y <= 8; y++) for (let x = -16; x <= 16; x++) {
    const d = Math.abs(x) / 16 + Math.abs(y) / 8; if (d > 1) continue;
    const wx = x / 2 + y, wy = y - x / 2, seam = Math.abs(wx) > 7.2 || Math.abs(wy) > 7.2;
    let col = hash01(m, x, y, 1) > 0.93 ? R[2] : R[3];                         // paler apron slab than the seawall top
    if ((x + 2 * y + 64) % 16 === 0 && !seam) col = R[2];
    // yellow edge line, 1.5 px, just inside each water side
    const q = (m & 4 && x < 0 && y > 0) || (m & 2 && x > 0 && y > 0) || (m & 1 && x > 0 && y < 0) || (m & 8 && x < 0 && y < 0);
    if (q && d > 0.74 && d <= 0.86) col = YEL;
    else if (!(m & 15) || (!q && d < 0.7)) { const u = (wx + wy) | 0; if (d < 0.5 && Math.abs(wx - wy) < 1.2 && u % 6 === 0) col = lt(R[4], 0.2); }
    if (x < 0 && y < 0 && d > 0.9) col = R[4];
    c.set(x, y, col);
  }
  // a white chevron on the apron, pointing at the water
  if (m & 15 && hash01(m, X, Y, 4) < 0.6) {
    const up = m & 3 ? 1 : -1;
    for (const [dx, dy] of [[-3, -1], [-2, 0], [-1, 1], [0, 2], [1, 1], [2, 0], [3, -1]]) c.set(dx, dy * up - 1, WHITE, 200);
  }
  for (let i = 0; i <= 16; i++) { if (m & 1) c.set(i, -8 + (i >> 1), R[4]); if (m & 8) c.set(-i, -8 + (i >> 1), R[4]); }
  const face = (sx, ok, light1, dark) => {
    if (!ok) return;
    for (let i = 0; i <= 16; i++) {
      const x = sx * i, yy = Math.round(8 - i / 2);
      for (let k = 1; k <= h; k++) c.set(x, yy + k, k === 1 ? light1 : k > h - 3 ? dk(dark, 0.3) : k % 5 === 0 ? dk(dark, 0.18) : dark);
      c.set(x, yy, light1);
    }
  };
  face(-1, m & 4, R[4], R[2]);
  face(1, m & 2, R[3], R[1]);
  if (bollard && m & 15) {   // a steel bollard on the coping
    const [bx, by] = m & 4 ? [-6, 3] : m & 2 ? [6, 3] : m & 1 ? [6, -4] : [-6, -4];
    c.rect(bx - 1, by - 3, 3, 4, S[2]); c.rect(bx - 1, by - 3, 3, 1, S[4]); c.set(bx + 1, by - 2, S[1]); c.set(bx + 1, by - 1, S[1]);
  }
  c.outline();
  // lights: recessed in the face, every 4 px along each water face, alternating cyan and white; a faint reflection below
  const lights = (sx, bit) => { if (!(m & bit)) return; for (let i = 3; i <= 14; i += 4) { const col = (i >> 2) & 1 ? NEON.white : NEON.cyan, x = sx * i, yy = Math.round(8 - i / 2); on(x, yy + 2, col); if (lit) { c.glow(x, yy + h + 2, NEON.cyan, 40); c.glow(x, yy + h + 3, NEON.cyan, 22); } } };
  lights(-1, 4); lights(1, 2);
  if (m & 1) for (let i = 3; i <= 14; i += 4) on(i, -8 + (i >> 1) + 1, NEON.cyan);
  if (m & 8) for (let i = 3; i <= 14; i += 4) on(-i, -8 + (i >> 1) + 1, NEON.cyan);
  c.flush(g, fx, fy, eg);
}
