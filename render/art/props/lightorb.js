// Engine prop art: lightorb (a slender lantern post of carved stone and bronze). p: { v (0: a blue orb floating over the
// post's claws, 1: a warm caged lantern hanging from a bronze crook) }. Foot = the 1x1 footprint's north corner; the post
// stands on the tile's middle. anchors.head: the light (its night pool centres below it).
import { Surf, ramp, rgbOf, V, footExtent, cyl } from './_yard-kit.js';

export const name = 'lightorb';
export const frames = 1;
const STONE = ramp('#9d9586'), BRONZE = ramp('#a8793a'), RUNE = rgbOf('#6fd3ff'), CORE = rgbOf('#e4f9ff'), DEEP = rgbOf('#3b86c4');
const FLAME = rgbOf('#ffcd68'), HOT = rgbOf('#fff4c8'), EMBER = rgbOf('#e8903c');
const TOP = 56, ORB = 68;
export function extent() { return footExtent(1, 1, 0, ORB + 12, [8, 2, 10, 1]); }
const head = v => (v ? [9, -46] : [0, -ORB]);

export function draw(g, p, fx, fy) {
  const s = new Surf(extent()), v = (p && p.v | 0) & 1;
  const [vx, vy] = V(8, 8);
  const post = (z0, z1, l, r, R) => { for (let z = z0; z < z1; z++) for (let x = -l; x <= r; x++) s.set(vx + x, vy - z, x === -l ? R[3] : x === r ? R[1] : R[2]); };
  cyl(s, 8, 8, 5.5, 0, 3, STONE, STONE[3]);
  cyl(s, 8, 8, 3.5, 3, 8, STONE, STONE[4]);
  post(8, 30, 2, 1, STONE);
  post(30, TOP, 1, 1, BRONZE);
  for (const z of [8, 28, TOP - 2]) s.rect(vx - 3, vy - z - 2, 6, 2, BRONZE[2]), s.rect(vx - 3, vy - z - 2, 6, 1, BRONZE[4]);
  // a rune cut into the stone shaft
  for (const [x, z] of [[-1, 22], [0, 21], [-1, 20], [-1, 19], [0, 18], [-1, 17]]) s.set(vx + x, vy - z, RUNE);
  if (!v) {
    // three claws cupping the air under the orb
    const ty = vy - TOP;
    s.rect(vx - 3, ty - 2, 6, 2, BRONZE[2]);
    for (const [x, y] of [[-4, -3], [-5, -4], [-5, -5], [-5, -6], [-4, -7]]) { s.set(vx + x, ty + y, BRONZE[3]); s.set(vx - x - 1, ty + y, BRONZE[1]); }
    s.rect(vx - 1, ty - 4, 2, 2, BRONZE[1]);
    s.outline();
    s.ell(vx, vy - ORB, 5.5, 5.5, (x, y, u, w) => {
      const d = (u + 0.35) ** 2 + (w + 0.35) ** 2;
      return d < 0.12 ? HOT : d < 0.6 ? CORE : d < 1.45 ? RUNE : DEEP;
    });
  } else {
    // a crook curling out to the right, and the cage hung from it
    const q = (x, z, c) => s.set(vx + x, vy - z, c);
    for (const [x, z] of [[0, 56], [0, 57], [1, 58], [1, 59], [2, 60], [3, 61], [4, 61], [5, 61], [6, 61], [7, 60], [8, 59], [9, 58], [9, 57]]) { q(x, z, BRONZE[3]); q(x, z - 1, BRONZE[1]); }
    for (const [x, z] of [[1, 49], [2, 50], [3, 52], [3, 53], [2, 54]]) q(x, z, BRONZE[2]);
    for (let z = 52; z < 57; z++) q(9, z, BRONZE[1]);
    const cx = vx + 9, cy = vy - 46;
    s.rect(cx - 1, cy - 7, 3, 1, BRONZE[3]); s.rect(cx - 3, cy - 6, 7, 1, BRONZE[2]); s.rect(cx - 4, cy - 5, 9, 1, BRONZE[1]);
    for (let y = -4; y <= 4; y++) for (let x = -3; x <= 3; x++) {
      s.set(cx + x, cy + y, Math.abs(x) === 3 ? BRONZE[x < 0 ? 3 : 1] : Math.abs(x) + Math.abs(y) / 2 <= 1 ? HOT : Math.abs(x) === 2 ? EMBER : FLAME);
    }
    s.rect(cx - 4, cy + 5, 9, 1, BRONZE[2]); s.rect(cx - 2, cy + 6, 5, 1, BRONZE[1]); s.set(cx, cy + 7, BRONZE[2]);
    s.outline();
  }
  // a soft halo and a few motes about the light
  const [hx, hy] = [vx + head(v)[0], vy + head(v)[1]], c = v ? FLAME : RUNE, R = 10;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y) / R, X = Math.round(hx) + x - s.x0, Y = Math.round(hy) + y - s.y0;
    if (d >= 1 || X < 0 || Y < 0 || X >= s.w || Y >= s.h) continue;
    const i = (Y * s.w + X) * 4;
    if (!s.d[i + 3]) { s.d[i] = c[0]; s.d[i + 1] = c[1]; s.d[i + 2] = c[2]; s.d[i + 3] = Math.round(130 * (1 - d)); }
  }
  if (!v) for (const [x, y] of [[-8, -3], [8, 1], [5, -8], [-6, 7]]) s.set(hx + x, hy + y, CORE);
  s.blit(g, fx, fy);
}
export const anchors = p => ({ head: head(p && p.v & 1) });
