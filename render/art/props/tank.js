// Engine prop art: tank (a storage tank for fuel or water on a low bund wall: a ringed cylinder with a stair round it).
// p: { w, h tiles (default 2x2), v 0..3 paint }. Foot = the footprint's north corner.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, cyl, line } from './_yard-kit.js';

export const name = 'tank';
export const frames = 1;
const PAINT = [ramp('#dcd7cb'), ramp('#a9bc9e'), ramp('#b9bdc2'), ramp('#c07a52')];
const BAND = [rgbOf('#b0473a'), rgbOf('#3f6e9e'), rgbOf('#4f8a5b'), rgbOf('#e8e2d4')];
const BUND = ramp('#9d9a92'), STAIR = rgbOf('#4a4650');
const H = 26;
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, H + 6, [2, 2, 2, 2]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), v = Math.abs(p && p.v | 0) % 4, X = w * 16, Y = h * 16, R = PAINT[v], s = new Surf(extent(p));
  // the bund: a low wall round the footprint
  s.box(1, 1, X - 1, 3, 0, 3, BUND); s.box(1, 1, 3, Y - 1, 0, 3, BUND);
  s.wpoly([[3, 3, 0.5], [X - 3, 3, 0.5], [X - 3, Y - 3, 0.5], [3, Y - 3, 0.5]], BUND[1]);
  const r = Math.min(X, Y) / 2 - 4, cx = X / 2, cy = Y / 2;
  cyl(s, cx, cy, r, 1, H, R, R[4]);
  s.box(1, Y - 3, X - 1, Y - 1, 0, 3, BUND); s.box(X - 3, 1, X - 1, Y - 1, 0, 3, BUND);
  // a painted band near the top, ring seams, the roof's centre vent, a stair winding up the lit side
  const [vx, vy] = V(cx, cy), rx = r * Math.SQRT2, ry = rx / 2;
  for (let x = Math.ceil(vx - rx + 1); x < vx + rx - 1; x++) {
    const u = (x + 0.5 - vx) / rx, e = ry * Math.sqrt(Math.max(0, 1 - u * u));
    for (let z = H - 6; z < H - 3; z++) s.set(x, Math.round(vy - z + e), BAND[v]);
    for (const z of [8, 15]) s.set(x, Math.round(vy - z + e), R[0]);
  }
  s.ell(vx, vy - H, 3, 1.5, R[2]); s.set(vx, vy - H - 2, R[1]);
  line(s, [cx - r * 0.95, cy + r * 0.3, 2], [cx - r * 0.3, cy + r * 0.95, H], STAIR);
  line(s, [cx - r * 0.95 + 1, cy + r * 0.3 + 1, 2], [cx - r * 0.3 + 1, cy + r * 0.95 + 1, H], R[0]);
  s.outline();
  s.blit(g, fx, fy);
}
