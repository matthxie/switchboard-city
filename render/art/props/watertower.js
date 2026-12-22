// Engine prop art: watertower (a riveted iron tank on four braced legs, a conical cap; it fed the steam cranes).
// p: { w, h tiles (default 2x2) }. Foot = the footprint's north corner.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, cyl, line } from './_yard-kit.js';

export const name = 'watertower';
export const frames = 1;
const IRON = ramp('#8a4a3a'), LEG = ramp('#3e3a44'), CAP = ramp('#4c4650'), STONE = ramp('#9d968a'), RIVET = rgbOf('#5e2e24');
const LZ = 26, TZ = 40;
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, TZ + 12, [3, 3, 3, 2]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), X = w * 16, Y = h * 16, s = new Surf(extent(p)), cx = X / 2, cy = Y / 2;
  const legs = [[7, 7], [X - 7, 7], [7, Y - 7], [X - 7, Y - 7]];
  const post = ([x, y]) => { s.box(x - 2, y - 2, x + 2, y + 2, 0, 2, STONE); s.box(x - 1, y - 1, x + 1, y + 1, 2, LZ, LEG); };
  post(legs[0]); post(legs[1]); post(legs[2]);
  for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3]]) {
    line(s, [...legs[a], 4], [...legs[b], LZ - 2], LEG[1]); line(s, [...legs[b], 4], [...legs[a], LZ - 2], LEG[1]);
  }
  post(legs[3]);
  cyl(s, cx, cy, 11, LZ, TZ, IRON, IRON[3]);
  const [vx, vy] = V(cx, cy), rx = 11 * Math.SQRT2, ry = rx / 2;
  for (let x = Math.ceil(vx - rx + 1); x < vx + rx - 1; x += 2) {
    const u = (x + 0.5 - vx) / rx, e = ry * Math.sqrt(Math.max(0, 1 - u * u));
    for (const z of [LZ + 3, TZ - 3]) s.set(x, Math.round(vy - z + e), RIVET);
  }
  s.poly([[vx - rx - 1, vy - TZ], [vx, vy - TZ - 11], [vx + rx + 1, vy - TZ]], (x) => (x < vx - 4 ? CAP[3] : x < vx + 3 ? CAP[2] : CAP[1]));
  s.ell(vx, vy - TZ, rx + 1, ry + 0.5, (x, y) => (y >= vy - TZ ? (x < vx ? CAP[2] : CAP[1]) : null));
  s.outline();
  s.blit(g, fx, fy);
}
