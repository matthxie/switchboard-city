// Kiosk: a vending kiosk / noodle stand with a lit screen and a striped awning. p.w 2 makes the 2-tile stand
// (long side along x, centred on the 2x1 footprint, counter facing +y like the old stall). Replaces wells, stalls, haystacks.
import { canvasOf, hash01, lt, dk } from '../px.js';
import { BODY, WINDOW_LIT } from '../palette.js';
import { box, solid, shadow, vOf, accentOf, neonCell } from './_kit.js';

export const name = 'kiosk';
export const frames = 1;
export const emissive = true;
const wide = p => (p && p.w | 0) >= 2;
export function extent(p, style) { return wide(p) ? [-44, -40, 44, 20] : [-28, -38, 28, 20]; }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), n = wide(p) ? 2 : 1, hx = 7 + (n - 1) * 8, col = accentOf(p, style, 2), R = BODY[v % 2 ? 'plum' : 'slate'], WL = WINDOW_LIT[v % 3];
  const c = canvasOf(...extent(p, style));
  shadow(c, 0, 2, 14 * n + 2, 6 * 1);
  const neon = neonCell(lit, col), seg = 15;
  // body
  box(c, 0, 0, hx, 5, 0, 15, {
    ...solid(R), deco: (f, a, b, z) => {
      if (f === 'l') {
        const sa = ((a + hx) % seg + seg) % seg;                // position inside this module
        if (z >= 5 && z <= 11 && sa >= 3 && sa <= 11) {         // lit screen
          if (z === 5 || z === 11 || sa === 3 || sa === 11) return lit ? { col: WL[0], glow: true } : BODY.teal[2];
          const row = hash01(v, Math.floor(sa / 2), z >> 1, n) > 0.5;
          return lit ? { col: row ? WL[2] : WL[1], glow: true } : (row ? BODY.teal[4] : BODY.teal[3]);
        }
        if (z === 3) return R[4];                                // counter ledge
        if (z === 1 || z === 13) return neon;
      }
      if (f === 'r' && (z === 2 || z === 13)) return neon;
      return null;
    },
  });
  // counter shelf sticking out
  box(c, 0, 6, hx - 1, 1, 3, 4, solid(BODY.steel));
  // awning: striped slab slanting out over the counter
  box(c, 0, 7, hx + 1, 4, 15, 17, {
    ...solid(R), deco: (f, a) => {
      const s = Math.floor((a + 40) / 3) & 1;
      return f === 'r' ? dk(s ? col : R[1], 0.4) : s ? col : R[4 - (f === 'top' ? 0 : 2)];
    },
  });
  box(c, 0, 0, hx - 1, 4, 17, 19, solid(BODY.steel));
  // roof gear: a vent and a small sign tube
  box(c, -hx + 4, -1, 2, 2, 19, 22, solid(BODY.concrete));
  box(c, hx - 5, 0, 5, 1, 19, 25, { ...solid(BODY.slate), deco: (f, a, b, z) => (f !== 'top' && (z === 19 + 1 || z === 23) ? neon : f === 'l' && z > 20 && z < 23 && hash01(v, a | 0) > 0.4 ? neon : null) });
  c.outline();
  c.flush(g, fx, fy, eg);
}
