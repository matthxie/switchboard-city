// Vent: a low AC unit, a planter box with a glowing strip, or a chimney vent. 8-16 px. Replaces bushes, beehives, troughs, woodpiles.
import { canvasOf, hash01, lt, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, vOf, accentOf, neonCell } from './_kit.js';

export const name = 'vent';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-20, -28, 20, 12]; }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), k = v % 3, col = accentOf(p, style, 4), neon = neonCell(lit, col), c = canvasOf(...extent(p, style));
  const put = (x, y, cc, a) => (lit ? c.glow(x, y, cc, a) : c.set(x, y, dk(cc, 0.22), a));
  shadow(c, 0, 1, 12, 5);
  if (k === 0) {            // AC unit
    box(c, 0, 0, 7, 5, 0, 9, {
      ...solid(BODY.steel), deco: (f, a, b, z) => {
        if (f === 'top') { const d = Math.hypot(a, b * 1.4); return d <= 3.6 ? (d > 2.6 ? BODY.steel[4] : BODY.slate[0]) : null; }
        if (f === 'l') return z === 3 ? neon : (a > -2 && a < 6 && z % 2 === 0 && z > 4) ? BODY.steel[0] : null;
        return z % 2 === 1 && z > 1 && z < 8 ? BODY.steel[0] : null;
      },
    });
    box(c, -3, 0, 1, 1, 9, 11, solid(BODY.steel));
    c.outline();
  } else if (k === 1) {     // planter with a glowing strip and sprouts
    box(c, 0, 0, 8, 6, 0, 6, { ...solid(BODY.concrete), deco: (f, a, b, z) => (z === 3 && f !== 'top' ? neon : f === 'top' && (Math.abs(a) > 6.5 || Math.abs(b) > 4.5) ? BODY.concrete[4] : f === 'top' ? BODY.teal[0] : null) });
    for (let i = 0; i < 7; i++) { const x = -7 + i * 2 + (i & 1), h = 3 + Math.floor(hash01(v, i) * 5), y0 = -4 + (x >> 2); for (let z = 0; z < h; z++) c.set(x, y0 - z, z === h - 1 ? lt(col, 0.3) : [30, 90, 80]); }
    c.outline();
  } else {                  // chimney vent with a hooded cap
    box(c, 0, 0, 6, 5, 0, 5, solid(BODY.concrete));
    for (let y = -14; y <= -4; y++) for (let x = -3; x <= 3; x++) c.set(x, y, x < -1 ? BODY.steel[3] : x < 2 ? BODY.steel[2] : BODY.steel[1]);
    for (let x = -5; x <= 5; x++) { c.set(x, -16, x < 0 ? BODY.steel[4] : BODY.steel[2]); c.set(x, -15, BODY.steel[1]); }
    c.outline();
    for (let x = -3; x <= 3; x++) put(x, -9, col);
    put(-1, -12, lt(col, 0.3)); put(2, -6, lt(col, 0.3));
  }
  c.flush(g, fx, fy, eg);
}
