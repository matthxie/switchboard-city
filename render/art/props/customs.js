// Engine prop art: customs (the customs house: pale stone, two floors of tall windows, a columned porch with a pediment,
// a slate roof and a clock cupola with a flag). p: { w, h tiles (default 4x2) }. Foot = the footprint's north corner.
// anchors.door: the porch's foot; anchors.flag: the flag's top.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, gable, windowOn, line, GLASS } from './_yard-kit.js';

export const name = 'customs';
export const frames = 1;
const STONE = ramp('#d6c39c'), TRIM = ramp('#efe6d2'), ROOF = ramp('#4f5866'), COPPER = ramp('#5f9a86'), DOOR = ramp('#4a3424');
const FLAG = rgbOf('#b8423a'), FLAG2 = rgbOf('#f2ead8'), POLE = rgbOf('#3a3440'), CLOCK = rgbOf('#f4efe2'), INK = rgbOf('#2a2430');
const H = 30;
export function extent(p) { const [w, h] = dimsOf(p, 4, 2); return footExtent(w, h, 0, H + 40, [4, 4, 4, 2]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 4, 2), X = w * 16, Y = h * 16, s = new Surf(extent(p));
  const x0 = 2, y0 = 1, x1 = X - 2, y1 = Y - 7;   // the body; the porch stands in front of it
  s.box(x0, y0, x1, y1, 0, H, STONE, (f, x, y, base) => {
    if (f === 't') return null;
    const z = f === 'l' ? (x + 2 * y1) / 2 - y : (2 * x1 - x) / 2 - y;
    return Math.round(z) === 15 || Math.round(z) === H - 1 ? (f === 'l' ? TRIM[2] : TRIM[1]) : z < 3 ? (f === 'l' ? STONE[1] : STONE[0]) : base;
  });
  const cx = (x0 + x1) / 2;
  for (let a = 4; a < x1 - x0 - 3; a += 6) {
    if (Math.abs(x0 + a + 1.5 - cx) < 10) continue;
    windowOn(s, 'l', x0, y0, x1, y1, a, 3, 3, 9, GLASS, TRIM[3]);
    windowOn(s, 'l', x0, y0, x1, y1, a, 18, 3, 8, GLASS, TRIM[3]);
  }
  for (let a = 4; a < y1 - y0 - 2; a += 6) for (const z of [3, 18]) windowOn(s, 'r', x0, y0, x1, y1, a, z, 3, 8, GLASS, TRIM[3]);
  gable(s, x0, y0, x1, y1, H, H + 9, ROOF, STONE[1]);
  // the porch: a door in the wall, four columns, an entablature and a pediment
  for (let i = -3; i <= 3; i++) for (let z = 0; z < 12; z++) { const [x, y] = V(cx + i, y1, z); s.set(x, y, Math.abs(i) === 3 || z === 11 ? DOOR[0] : DOOR[2]); }
  const py = y1 + 5;
  s.box(cx - 10, y1, cx + 10, py + 1, 0, 2, TRIM);
  for (const dx of [-9, -3, 3, 9]) s.box(cx + dx - 1, py - 2, cx + dx + 1, py, 2, 20, TRIM);
  s.box(cx - 11, y1, cx + 11, py + 1, 20, 23, TRIM);
  s.wpoly([[cx - 11, py + 1, 23], [cx + 11, py + 1, 23], [cx, py + 1, 30]], TRIM[2]);
  line(s, [cx - 11, py + 1, 23], [cx, py + 1, 30], TRIM[4]);
  s.wpoly([[cx - 11, y1, 23], [cx, y1, 30], [cx, py + 1, 30], [cx - 11, py + 1, 23]], ROOF[3]);
  // the cupola with a clock, a copper dome and the flag
  const cy = (y0 + y1) / 2;
  s.box(cx - 4, cy - 4, cx + 4, cy + 4, H + 4, H + 14, TRIM);
  { const [x, y] = V(cx, cy + 4, H + 9); s.ell(x - 1, y, 2.6, 2.6, CLOCK); s.set(x - 1, y, INK); s.set(x - 1, y - 1, INK); s.set(x, y, INK); }
  { const [x, y] = V(cx, cy, H + 14); s.ell(x, y - 2, 7, 4.5, (xx, yy, u, vv) => (yy > y - 1 ? null : u < -0.3 ? COPPER[3] : u < 0.3 ? COPPER[2] : COPPER[1])); }
  line(s, [cx, cy, H + 17], [cx, cy, H + 34], POLE);
  { const [x, y] = V(cx, cy, H + 33); for (let i = 1; i <= 7; i++) for (let j = 0; j < 4; j++) s.set(x + i, y + j + (i >> 2), j < 2 ? FLAG : FLAG2); }
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w, h] = dimsOf(p, 4, 2); return { door: V(w * 8, h * 16 - 2, 0).map(Math.round), flag: V(w * 8, h * 8 - 3, H + 34).map(Math.round) }; };
