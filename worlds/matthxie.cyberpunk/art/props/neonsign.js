// Neon sign: a standing board on two legs with glyph-like neon blocks. Replaces banners, signposts, laundry.
import { canvasOf, hash01, lt, dk } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, shadow, vOf, accentOf, planeX, planeY, neonCell } from './_kit.js';

export const name = 'neonsign';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return [-26, -52, 26, 12]; }
// shapes: [width px along the face, height px, corner cut]
const SHAPES = [[22, 11, 0], [11, 21, 0], [24, 13, 3]];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = vOf(p), k = v % 3, [W, H, cut] = SHAPES[k], col = accentOf(p, style), alt = lt(NEON.cyan === col ? NEON.magenta : NEON.cyan, 0.1);
  const S = BODY.steel, c = canvasOf(...extent(p, style)), faceY = p && p.dir ? p.dir === 'x' : (v & 8) === 0, z0 = 12;
  shadow(c, 0, 1, 13, 5);
  // legs at both ends of the panel, in the panel's plane
  const half = W / 2, legs = faceY ? [[-half + 2, 0], [half - 3, 0]] : [[0, -half + 2], [0, half - 3]];
  for (const [lx, ly] of legs) box(c, lx, ly, 1, 1, 0, z0 + 1, solid(S));
  const back = BODY.slate, inside = (u, kk) => !(cut && ((u < cut && kk < cut - u) || (u >= W - cut && kk < u - (W - cut) + 1) || (u < cut && kk >= H - (cut - u)) || (u >= W - cut && kk >= H - (u - (W - cut) + 1))));
  const cell = (u, kk) => {
    if (!inside(u, kk)) return null;
    const rim = u === 0 || u === W - 1 || kk === 0 || kk === H - 1 || !inside(u - 1, kk) || !inside(u + 1, kk) || !inside(u, kk - 1) || !inside(u, kk + 1);
    if (rim) return neonCell(lit, col);
    // glyph blocks on a 3x2 px grid, 1 px margin
    const gu = Math.floor((u - 2) / 3), gk = Math.floor((kk - 2) / 3), inU = (u - 2) % 3 < 2, inK = (kk - 2) % 3 < 2;
    if (u >= 2 && kk >= 2 && u < W - 2 && kk < H - 2 && inU && inK && hash01(v, gu, gk, k) > 0.48) return neonCell(lit, hash01(v, gk, gu, 9) > 0.7 ? alt : lt(col, 0.2));
    return u < W / 2 ? back[1] : back[0];
  };
  if (faceY) planeY(c, -half, -half + W - 1, 0, z0, z0 + H, cell); else planeX(c, -half, -half + W - 1, 0, z0, z0 + H, cell);
  c.outline();
  c.flush(g, fx, fy, eg);
}
