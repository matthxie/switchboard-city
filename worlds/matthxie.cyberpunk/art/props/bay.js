// Hover-barge berth: a thin floating frame on the water, 1 tile wide and p.len tiles long (default 3) along p.dir ('y' default,
// 'x' along +x), a cyan ripple on the water along its sides, guide lights along both rails (green one side, red the other),
// and a hologram of the berth number p.n (1..99; else p.v) above the head end (the north end, a = 0). Pivot: the
// footprint's NORTH corner, drawn at the water surface (z 0).
import { canvasOf, lt } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, view, boxExt } from './_kit.js';

export const name = 'bay';
export const frames = 1;
export const emissive = true;
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'];
const HOLO_Z = 24, GREEN = [60, 255, 120], RED = [255, 60, 70], HOLO = NEON.cyan;
const dims = p => { const L = Math.max(1, ((p && p.len) | 0) || 3) * 16; return (p && p.dir) === 'x' ? [L, 16] : [16, L]; };
export function extent(p, style) { const [W, L] = dims(p); return boxExt(0, 0, W, L, -2, HOLO_Z + 16, 6); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const [W, L] = dims(p), alongX = W > L, len = alongX ? W : L, c = canvasOf(...extent(p, style)), R = BODY.steel;
  const n = Math.max(0, Math.min(99, (p && (p.n ?? p.v)) | 0)), ds = n > 9 ? [Math.floor(n / 10), n % 10] : [n];
  const w = (a, b) => (alongX ? [a, b] : [b, a]);                 // (along, across) -> world
  const rail = (b, col) => {
    const [cx, cy] = w(len / 2, b), [hx, hy] = alongX ? [len / 2, 1] : [1, len / 2];
    box(c, cx, cy, hx, hy, 0, 2, { ...solid(R), deco: f => (f === 'top' ? R[4] : null) });
    for (let a = 4; a < len; a += 8) { const [x, y] = view(...w(a, b), 3); lit ? c.glow(x, y, col) : c.set(x, y, lt(col, 0.1) && col.map(v => v * 0.55)); if (lit) { c.glow(x, y - 1, col, 90); c.glow(x, y + 1, col, 50); } }
  };
  shadow(c, ...view(...w(len / 2, 8)), Math.round(len / 2), 5, 28);
  // a broken cyan ripple on the water just outside each rail (the frame floats: it sits in the water, not on it)
  for (let a = 1; a < len; a += 1) for (const bb of [-0.5, 16.5]) { const [x, y] = view(...w(a, bb), 0); if ((x + y) & 1) continue; (lit ? c.glow : c.set).call(c, x, y, HOLO, lit ? 40 : 48); }
  rail(1.5, GREEN); rail(14.5, RED);
  for (let a = 0; a <= len; a += 8) {                               // cross beams: the ends and every half tile
    const [cx, cy] = w(a, 8), [hx, hy] = alongX ? [1, 6.5] : [6.5, 1];
    box(c, Math.min(Math.max(cx, 1), W - 1), Math.min(Math.max(cy, 1), L - 1), hx, hy, 0, 1, solid(R));
  }
  // projector at the head end and its faint beam
  const [px, py] = w(3, 8); box(c, px, py, 2, 2, 0, 4, { ...solid(BODY.concrete), deco: (f, a, b, z) => (z === 3 && f !== 'top' ? { col: HOLO, glow: lit, a: 255 } : null) });
  const [hx, hy] = view(px, py, HOLO_Z - 6);
  if (lit) for (let z = 5; z < HOLO_Z - 8; z += 2) c.glow(...view(px, py, z), HOLO, 40);
  // hologram: scaled 3x5 digits (2 px per pixel) in screen space, scanlines every other row, a frame bar underneath
  const dw = ds.length * 7 - 1, x0 = hx - (dw >> 1), y0 = hy - 10;
  ds.forEach((d, i) => { for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (DIGITS[d][r * 3 + k] === '1')
    for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) { const x = x0 + i * 7 + k * 2 + q, y = y0 + r * 2 + j, col = j ? lt(HOLO, 0.1) : lt(HOLO, 0.5); lit ? c.glow(x, y, col, j ? 190 : 255) : c.set(x, y, [24, 140, 170], j ? 170 : 215); } });
  for (let x = x0 - 1; x <= x0 + dw; x++) (lit ? c.glow : c.set).call(c, x, y0 + 12, HOLO, lit ? 130 : 120);
  c.outline(0.5);
  c.flush(g, fx, fy, eg);
}
