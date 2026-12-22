// Engine prop art: cistern (a stone well-house: a round ashlar cistern under a shingle roof on posts, a windlass with its
// bucket, and a stone trough). p: { w, h tiles (default 2x2) }. Foot = the footprint's north corner.
import { Surf, ramp, rgbOf, h2, V, dimsOf, footExtent, cyl, line, gable } from './_yard-kit.js';

export const name = 'cistern';
export const frames = 1;
const STONE = ramp('#a8a092'), TIMBER = ramp('#7d5232'), ROOF = ramp('#a9503a'), PLASTER = rgbOf('#d8c7a0'), IRON = ramp('#45414e');
const WATER = [rgbOf('#2d5b93'), rgbOf('#4a86b8'), rgbOf('#9bd4ea')], MOSS = rgbOf('#6f8a4a');
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, 42, [3, 3, 3, 3]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), X = w * 16, Y = h * 16, s = new Surf(extent(p)), cx = X / 2, cy = Y / 2 - 2;
  const post = x => { s.box(x - 1.5, cy - 1.5, x + 1.5, cy + 1.5, 0, 26, TIMBER); };
  post(cx - 12);
  // the cistern wall in coursed stone, the water inside
  const R = 9.5, H = 11;
  cyl(s, cx, cy, R, 0, H, STONE, STONE[4]);
  const [vx, vy] = V(cx, cy), rx = R * Math.SQRT2, ry = rx / 2;
  for (let x = Math.ceil(vx - rx); x < vx + rx - 0.5; x++) {
    const u = (x + 0.5 - vx) / rx, e = ry * Math.sqrt(Math.max(0, 1 - u * u)), t = u < -0.55 ? 2 : u < 0.1 ? 1 : 0;
    for (const z of [3, 7]) s.set(x, Math.round(vy - z + e), STONE[t]);
    for (let z = 0; z < H - 1; z++) if ((x + (z / 4 | 0) * 3) % 6 === 0) s.set(x, Math.round(vy - z + e), STONE[t]);
    if (h2(x, 3, 1) % 4 === 0) s.set(x, Math.round(vy + e), MOSS);
  }
  s.ell(vx, vy - H, rx - 3, ry - 1.5, (x, y, u, v) => (v < -0.35 ? STONE[0] : (u + v * 2) > 0.7 ? WATER[1] : WATER[0]));
  s.set(vx - 3, vy - H + 1, WATER[2]); s.set(vx - 2, vy - H + 1, WATER[2]);
  // windlass between the posts, rope and bucket, crank
  line(s, [cx - 12, cy, 21], [cx + 12, cy, 21], TIMBER[3]); line(s, [cx - 12, cy, 20], [cx + 12, cy, 20], TIMBER[1]);
  for (let a = -3; a <= 3; a++) { const [x, y] = V(cx + a, cy, 21); s.set(x, y, a & 1 ? PLASTER : TIMBER[0]); s.set(x, y + 1, TIMBER[0]); }
  s.rect(vx + 1, vy - 20, 1, 5, PLASTER);
  s.rect(vx - 1, vy - 16, 5, 5, TIMBER[2]); s.rect(vx - 1, vy - 16, 2, 5, TIMBER[3]); s.rect(vx - 1, vy - 14, 5, 1, IRON[2]); s.rect(vx - 1, vy - 17, 5, 1, IRON[3]);
  post(cx + 12);
  const [kx, ky] = V(cx + 14, cy, 21); s.rect(kx, ky, 3, 1, IRON[2]); s.rect(kx + 2, ky, 1, 4, IRON[2]); s.rect(kx + 2, ky + 4, 2, 1, IRON[3]);
  // braces and the shingle roof
  for (const [x, d] of [[cx - 12, 4], [cx + 12, -4]]) line(s, [x, cy, 22], [x + d, cy, 26], TIMBER[1]);
  gable(s, cx - 13, cy - 7, cx + 13, cy + 7, 26, 37, ROOF, PLASTER);
  for (let a = -14; a <= 14; a += 4) for (const k of [0.3, 0.65]) { const [x, y] = V(cx + a + k * 3, cy + 9 * (1 - k), 26 + 11 * k); s.set(x, y, ROOF[1]); }
  line(s, [cx - 15, cy + 9, 26], [cx + 15, cy + 9, 26], ROOF[0]);
  const [tx, ty] = V(cx + 15, cy, 37); s.rect(tx - 1, ty - 3, 1, 3, IRON[2]); s.set(tx - 1, ty - 4, rgbOf('#e8c25a'));
  // the stone trough in front
  const a0 = cx - 9, a1 = cx + 9, b0 = Y - 7, b1 = Y - 1;
  s.box(a0, b0, a1, b1, 0, 5, STONE);
  s.wpoly([[a0 + 1.5, b0 + 1.5, 5], [a1 - 1.5, b0 + 1.5, 5], [a1 - 1.5, b1 - 1.5, 5], [a0 + 1.5, b1 - 1.5, 5]], WATER[1]);
  line(s, [a0 + 4, b0 + 3, 5], [a0 + 8, b0 + 3, 5], WATER[2]);
  line(s, [a0, b1, 5], [a1, b1, 5], STONE[4]);
  s.outline();
  s.blit(g, fx, fy);
}
