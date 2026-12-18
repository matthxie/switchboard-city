// Street lamp: an angular post with a bent arm and a neon tube head. Replaces lamps.
import { canvasOf, lt } from '../px.js';
import { BODY } from '../palette.js';
import { box, solid, shadow, vOf, accentOf, neonOf } from './_kit.js';

export const name = 'streetlamp';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-28, -54, 28, 14]; }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const S = BODY.steel, col = accentOf(p, style, 3), c = canvasOf(...extent(p, style)), put = neonOf(c, lit);
  const flip = vOf(p) % 2 ? -1 : 1;
  shadow(c, 0, 1, 10, 4);
  if (lit) for (let y = -2; y <= 6; y++) for (let x = -20; x <= 20; x++) { const d = (x * x) / 400 + ((y - 2) * (y - 2)) / 25; if (d < 1) c.glow(x, y, col, Math.round(46 * (1 - d))); }
  box(c, 0, 0, 4, 4, 0, 3, solid(BODY.concrete));
  for (let y = -32; y <= -3; y++) { c.set(-1, y, S[3]); c.set(0, y, S[2]); c.set(1, y, S[1]); }
  c.rect(-2, -9, 5, 2, S[2]); c.set(-2, -9, S[3]);
  // angular arm: up, then a 45 degree brace, then flat
  for (let i = 0; i < 5; i++) { c.set(flip * (2 + i), -33 - i, S[2]); c.set(flip * (2 + i), -32 - i, S[1]); }
  for (let x = 7; x <= 15; x++) { c.set(flip * x, -38, S[3]); c.set(flip * x, -37, S[1]); }
  // head: housing with the tube under it
  c.rect(flip > 0 ? 6 : -17, -41, 12, 3, S[2]); c.rect(flip > 0 ? 6 : -17, -41, 12, 1, S[4]);
  c.outline();
  const x0 = flip > 0 ? 7 : -16;
  for (let x = 0; x < 10; x++) { put(x0 + x, -37, lt(col, 0.45)); put(x0 + x, -36, col); }
  put(x0 - 1, -36, col, 150); put(x0 + 10, -36, col, 150);
  if (lit) for (let x = -1; x < 11; x++) { put(x0 + x, -35, col, 90); put(x0 + x, -34, col, 40); }
  c.flush(g, fx, fy, eg);
}
