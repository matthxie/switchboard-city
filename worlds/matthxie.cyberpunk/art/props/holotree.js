// Hologram tree: a slim planter with a pole and a translucent canopy of scanlines (cyan or magenta). Replaces trees.
import { canvasOf, lt } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, vOf, neonCell, neonOf, hexOr } from './_kit.js';

export const name = 'holotree';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-24, -62, 24, 12]; }

// canopy shapes by variant: inside(x, y) in view px about the pivot
const SHAPES = [
  (x, y) => ((x * x) / 196 + ((y + 38) * (y + 38)) / 144) <= 1,                                           // round crown
  (x, y) => y >= -58 && y <= -22 && Math.abs(x) <= (y + 58) * 0.4 + 0.5 && (y < -30 || Math.abs(x) <= 14),   // cone
  (x, y) => ((x + 6) ** 2 / 100 + (y + 34) ** 2 / 81) <= 1 || ((x - 6) ** 2 / 81 + (y + 43) ** 2 / 64) <= 1, // two lobes
];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), k = v % 3, col = style && style.accent ? hexOr(style.accent, null) : null, holo = col || (k === 1 ? NEON.magenta : NEON.cyan);
  const R = BODY.concrete, S = BODY.steel, neon = neonCell(lit, holo);
  const c = canvasOf(...extent(p, style));
  shadow(c, 0, 1, 14, 5);
  box(c, 0, 0, 6, 6, 0, 5, { ...solid(R), deco: (f, a, b, z) => (z === 2 && f !== 'top' ? neon : null) });
  box(c, 0, 0, 4, 4, 5, 6, { ...solid(S) });
  for (let y = -30; y <= -6; y++) { c.set(-1, y, S[3]); c.set(0, y, S[2]); c.set(1, y, S[1]); }
  c.set(0, -20, S[4]); c.set(-1, -12, S[4]);
  c.outline();
  const inside = SHAPES[k], put = neonOf(c, lit);
  for (let y = -62; y <= -10; y++) for (let x = -24; x <= 24; x++) {
    if (!inside(x, y)) continue;
    const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
    const scan = y & 1;
    put(x, y, edge ? lt(holo, 0.35) : holo, edge ? 235 : scan ? 62 : 118);
  }
  // inner branch lines
  for (let y = -34; y >= -50; y -= 4) { put(0, y, lt(holo, 0.5), 170); put(y % 8 ? -2 : 2, y - 2, lt(holo, 0.5), 150); }
  c.flush(g, fx, fy, eg);
}
