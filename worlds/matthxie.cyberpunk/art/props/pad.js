// Landing pad: a flat hover dock, a concrete deck over the water with neon edge lights and a painted H or chevrons.
// Replaces the pier. Same conventions as pier.js: the pivot is the footprint's NORTH corner, 16 world px a tile, the deck
// top DECK px above the water on pylons. Size: pier style (p.dir 'y': 2 tiles across x, p.len along y; 'x': len along x,
// 2 across) when p.len is given, else p.w x p.h tiles.
import { canvasOf, hash01, lt, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, vOf, accentOf, neonCell, boxExt } from './_kit.js';

export const name = 'pad';
export const frames = 1;
export const emissive = true;
export const DECK = 6, THICK = 3, PAD_W = 2;
const size = p => {
  if (p && (p.len | 0) > 0) { const L = Math.max(1, p.len | 0) * 16, W = PAD_W * 16; return p.dir === 'x' ? [L, W] : [W, L]; }
  return [Math.max(1, (p && p.w | 0) || PAD_W) * 16, Math.max(1, (p && p.h | 0) || 3) * 16];
};
export function extent(p, style) { const [W, L] = size(p); return boxExt(0, 0, W, L, -6, DECK + 1, 6); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), [W, L] = size(p), col = accentOf(p, style, 1), neon = neonCell(lit, col), R = BODY.concrete, S = BODY.steel;
  const c = canvasOf(...extent(p, style));
  // pylons under the near edges every tile border, plus the far corners
  for (let s = 0; s <= Math.max(W, L); s += 16) {
    if (s <= W) box(c, s, L - 1.5, 1.5, 1.5, -6, DECK - THICK, solid(S));
    if (s <= L) box(c, W - 1.5, s, 1.5, 1.5, -6, DECK - THICK, solid(S));
  }
  const chev = ((v >> 1) & 1) === 1 && Math.max(W, L) >= 32, alongX = W >= L;
  box(c, W / 2, L / 2, W / 2, L / 2, DECK - THICK, DECK + 1, {
    ...solid(R), deco: (f, a, b, z) => {
      const wx = a + W / 2, wy = b + L / 2;
      if (f !== 'top') return z === DECK - 1 ? neon : z === DECK - THICK ? R[0] : null;
      const dx = Math.min(wx, W - wx), dy = Math.min(wy, L - wy), d = Math.min(dx, dy);
      const pos = dx < dy ? wy : wx;                                       // along the nearest edge
      if (d < 1.1) return R[4];                                            // worn kerb
      if (d >= 1.2 && d < 2.2 && Math.abs(((pos % 8) + 8) % 8 - 4) < 0.8) return neonCell(lit, lt(col, 0.5));   // edge lights
      if (d >= 3 && d < 4 && Math.floor(pos / 4) % 2 === 0) return neon;   // dashed border
      // painted mark, centred; u along the long axis, w across
      const u = (alongX ? wx - W / 2 : wy - L / 2), w = (alongX ? wy - L / 2 : wx - W / 2);
      if (chev) {
        const m = ((u % 8) + 8) % 8, vv = Math.abs(w) * 0.9; if (Math.abs(w) < 9 && Math.abs(m - 4 - vv) < 1.1 && Math.abs(u) < Math.max(W, L) / 2 - 7) return neon;
      } else {
        const h = 9; if (Math.abs(u) <= h && (Math.abs(Math.abs(w) - 6) < 1.4 || (Math.abs(w) <= 6 && Math.abs(u) < 1.2) )) return neon;   // H: two bars and a crossbar
      }
      if (((Math.floor(wx / 16) + Math.floor(wy / 16)) & 1) && hash01(v, Math.floor(wx / 4), Math.floor(wy / 4)) > 0.7) return R[4 - 1];
      return (Math.floor(wx) % 16 === 0 || Math.floor(wy) % 16 === 0) ? R[1] : null;
    },
  });
  c.outline();
  c.flush(g, fx, fy, eg);
}
