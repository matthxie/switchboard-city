// Antenna mast: thin lattice mast with crossbars, a dish and a blinking red tip light. Replaces pine trees.
import { canvasOf, hash01 } from '../px.js';
import { BODY } from '../palette.js';
import { box, solid, shadow, vOf, neonOf } from './_kit.js';

export const name = 'antenna';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-20, -72, 20, 12]; }
const RED = [255, 42, 58];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), H = 52 + (v % 4) * 4, S = BODY.steel, c = canvasOf(...extent(p, style)), put = neonOf(c, lit);
  shadow(c, 0, 1, 11, 4);
  box(c, 0, 0, 5, 5, 0, 4, solid(BODY.concrete));
  box(c, 0, 0, 3, 3, 4, 7, solid(S));
  // mast: 2 px, lattice cross-ticks every 4 px
  for (let y = -H; y <= -7; y++) {
    c.set(-1, y, S[3]); c.set(0, y, S[2]);
    if ((y & 3) === 0) { c.set(1, y, S[1]); c.set(-2, y, S[1]); }
  }
  // crossbars
  const bars = [[-H + 8, 6], [-H + 15, 4], [-H + 24, 8]];
  bars.forEach(([y, w], i) => { if (i === 1 && v % 2) return; for (let x = -w; x <= w; x++) c.set(x, y, x < 0 ? S[3] : S[1]); c.set(-w, y - 1, S[4]); c.set(w, y - 1, S[2]); });
  // dish on the right of the lower crossbar (a small bowl)
  const dy = -H + 30, dir = v % 2 ? -1 : 1;
  for (let y = -4; y <= 4; y++) for (let x = -3; x <= 3; x++) {
    const d = (x * x) / 12 + (y * y) / 20; if (d > 1) continue;
    c.set(dir * (8 + x), dy + y, d > 0.62 ? S[4] : x * dir < 0 ? S[0] : S[3]);
  }
  for (let x = 2; x <= 5; x++) c.set(dir * x, dy, S[1]);
  c.set(dir * 11, dy, S[4]); c.set(dir * 10, dy, S[2]);
  c.outline();
  // tip light: blinks; a halo at night
  const on = (Math.floor((t || 0) * 2) & 1) === 0;
  put(0, -H - 2, on ? RED : [120, 20, 36]); put(-1, -H - 2, on ? RED : [120, 20, 36]); put(0, -H - 3, on ? [255, 160, 170] : [150, 30, 44]);
  put(-1, -H - 3, on ? RED : [120, 20, 36]);
  if (lit && on) for (const [x, y] of [[-3, -H - 2], [2, -H - 2], [-1, -H - 5], [0, -H], [-2, -H]]) put(x, y, RED, 90);
  // small status light mid-mast
  put(1, -H + 20, hash01(v) > 0.5 ? [0, 255, 200] : [255, 179, 71]);
  c.flush(g, fx, fy, eg);
}
