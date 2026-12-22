// Engine prop art: boxes (a block of freight containers, stacked one to four high in rows along x). p: { w, h tiles, v seed
// (colours and heights) }. Foot = the footprint's north corner. A container is a tile long and half a tile wide.
import { Surf, h2, dimsOf, footExtent, BOX_COLS } from './_yard-kit.js';

export const name = 'boxes';
export const frames = 1;
const CH = 9;   // px a container stands
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, 4 * CH + 1, [1, 1, 1, 1]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), v = p && p.v | 0, s = new Surf(extent(p));
  for (let j = 0; j < h * 2; j++) for (let i = 0; i < w; i++) {
    const hh = h2(i + 31 * v, j, 11), n = 1 + ((hh >>> 3) % 4 === 0 ? 0 : (hh >>> 5) % 3 + ((hh >>> 9) & 1));
    for (let k = 0; k < Math.min(4, n); k++) {
      const R = BOX_COLS[h2(i, j * 5 + k, v + 3) % BOX_COLS.length], x0 = i * 16 + 0.5, x1 = x0 + 15, y0 = j * 8 + 0.5, y1 = y0 + 7, z0 = k * CH, z1 = z0 + CH - 0.5;
      s.box(x0, y0, x1, y1, z0, z1, R, (f, x, y, base) => {
        if (f === 'l') return (x & 1) ? R[1] : base;                  // the corrugated side
        if (f === 'r') return (x % 3 === 0) ? R[0] : base;            // the doors' bars
        return base;
      });
    }
  }
  s.outline();
  s.blit(g, fx, fy);
}
