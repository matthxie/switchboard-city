// Seawall: one shore tile of concrete. A flat top at ground level and a vertical face dropping into the water on each side
// that faces water. p.v is a bitmask of water sides (N 1, E 2, S 4, W 8); only the S and E faces show from the camera, N and W
// get a lip. Edge lights sit on every other tile (hash01 of the mask and p.x / p.y when the host gives them).
import { canvasOf, hash01, lt, dk } from '../px.js';
import { BODY } from '../palette.js';

export const name = 'seawall';
export const frames = 1;
export const emissive = true;
export const DROP = 12;
export function extent(p, style) { return [-19, -10, 20, 8 + DROP + 4]; }
const R = BODY.concrete, LIGHT = [0, 229, 255], AMBER = [255, 179, 71];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const m = ((p && p.v) | 0) & 15, c = canvasOf(...extent(p, style));
  const h = DROP + (hash01(m, (p && p.x) | 0, (p && p.y) | 0) > 0.5 ? 1 : 0) - 1;
  const light = hash01(m, (p && p.x | 0), (p && p.y | 0), 7) < 0.5, lc = hash01(m, 3) > 0.5 ? LIGHT : AMBER;
  // top diamond: half 16 x 8; a 1 px slab margin
  for (let y = -8; y <= 8; y++) for (let x = -16; x <= 16; x++) {
    const d = Math.abs(x) / 16 + Math.abs(y) / 8; if (d > 1) continue;
    const wx = x / 2 + y, wy = y - x / 2, seam = Math.abs(wx) > 7.2 || Math.abs(wy) > 7.2;
    let col = (hash01(m, x, y, 1) > 0.93) ? R[1] : R[2 + ((x + y) & 1 && hash01(m, x >> 1, y) > 0.5 ? 0 : 0)];
    if ((x + 2 * y + 64) % 16 === 0 && !seam) col = R[1];
    if (x < 0 && y < 0 && d > 0.9) col = R[3];
    c.set(x, y + 0, col);
  }
  // lips on N (top-right edge) and W (top-left edge): a bright coping line along the edge
  for (let i = 0; i <= 16; i++) {
    if (m & 1) c.set(i, -8 + (i >> 1) , R[4]);
    if (m & 8) c.set(-i, -8 + (i >> 1), R[4]);
  }
  // faces: S edge (bottom-left, light) and E edge (bottom-right, shaded)
  const face = (sx, ok, light1, dark) => {
    if (!ok) return;
    for (let i = 0; i <= 16; i++) {
      const x = sx * i, y = 8 - (i >> 1) - (i & 1 ? 0 : 0);
      const yy = Math.round(8 - i / 2);
      for (let k = 1; k <= h; k++) c.set(x, yy + k, k === 1 ? light1 : k > h - 3 ? dk(dark, 0.3) : k % 5 === 0 ? dk(dark, 0.18) : dark);
      c.set(x, yy, light1);
    }
  };
  face(-1, m & 4, R[4], R[2]);
  face(1, m & 2, R[3], R[1]);
  // pillars of wet shade at the bottom of each face
  c.outline();
  // edge lights: on the S / E edge tops (only when the tile has that water side)
  const on = (x, y) => (lit ? c.glow(x, y, lc) : c.set(x, y, dk(lc, 0.25)));
  if (light) {
    if (m & 4) { on(-8, 4); on(-9, 4); }
    if (m & 2) { on(8, 4); on(9, 4); }
    if (m & 1 && !(m & 2)) on(8, -4);
    if (m & 8 && !(m & 4)) on(-8, -4);
  }
  c.flush(g, fx, fy, eg);
}
