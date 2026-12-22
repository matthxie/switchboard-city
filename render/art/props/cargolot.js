// Engine prop art: cargolot (a lot of trade goods stacked one to three high: dyed-cloth bales, pale crates, dark casks and
// sacks, in coloured lots). p: { w, h tiles, v seed (colours and heights) }. Foot = the footprint's north corner.
// The goods pieces (crate, bale, keg, sack) are shared with the other goods props.
import { Surf, ramp, h2, V, dimsOf, footExtent, line } from './_yard-kit.js';

export const name = 'cargolot';
export const frames = 1;

export const CLOTH = ['#b0473a', '#3f6e9e', '#d9a52e', '#4f8a5b', '#7a4f7e'].map(ramp);   // madder, woad, saffron, green, plum
export const PALE = ramp('#c99a5e'), OAK = ramp('#7d5232'), HOOP = ramp('#45414e'), SACKING = ramp('#cbb586'), ROPE = ramp('#e3d3a6');

/** A plank crate in the box x0..x1, y0..y1, z0..z1: framed faces with a brace. */
export function crate(s, x0, y0, x1, y1, z0, z1, R = PALE) {
  s.box(x0, y0, x1, y1, z0, z1, R);
  line(s, [x0 + 1, y1, z0 + 1], [x1 - 1, y1, z1 - 1], R[1]);
  line(s, [x1, y1 - 1, z0 + 1], [x1, y0 + 1, z1 - 1], R[0]);
  for (const z of [z0, z1]) { line(s, [x0, y1, z], [x1, y1, z], z === z1 ? R[4] : R[0]); line(s, [x1, y0, z], [x1, y1, z], z === z1 ? R[3] : R[0]); }
  for (const [x, y, c] of [[x0, y1, R[3]], [x1, y1, R[4]], [x1, y0, R[2]]]) line(s, [x, y, z0], [x, y, z1], c);
}

/** A cloth-wrapped bale: a box with its corners knocked soft and two rope ties. */
export function bale(s, x0, y0, x1, y1, z0, z1, R) {
  s.box(x0, y0, x1, y1, z0, z1, R);
  line(s, [x0, y1, z1], [x1, y1, z1], R[4]); line(s, [x1, y0, z1], [x1, y1, z1], R[3]);
  line(s, [x0, y1, z0], [x1, y1, z0], R[0]); line(s, [x1, y0, z0], [x1, y1, z0], R[0]);
  // one tie round the middle and the cloth's fold on the lit face
  const x = (x0 + x1) / 2;
  line(s, [x, y1, z0 + 1], [x, y1, z1], ROPE[1]); line(s, [x, y0 + 1, z1], [x, y1, z1], ROPE[2]);
  const [kx, ky] = V(x, y1, (z0 + z1) / 2); s.rect(kx - 1, ky, 3, 2, ROPE[3]);
  line(s, [x0 + 1, y1, z1 - 2], [x - 1.5, y1, z1 - 3], R[1]);
}

/** An upright cask of radius r world px, its foot at (cx, cy, z0), h px tall. */
export function keg(s, cx, cy, z0, r, h, R = OAK) {
  const [vx, vy] = V(cx, cy, z0), rx = r * Math.SQRT2, ry = rx / 2;
  for (let z = 0; z <= h; z++) {
    const w = rx * (0.86 + 0.2 * Math.sin(Math.PI * z / h)), e = ry * 0.9;
    for (let x = Math.floor(vx - w); x <= Math.ceil(vx + w); x++) {
      const u = (x + 0.5 - vx) / w;
      if (Math.abs(u) > 1) continue;
      let t = u < -0.55 ? 3 : u < 0.1 ? 2 : u < 0.6 ? 1 : 0;
      const hoop = z === 1 || z === h - 2;
      if (!hoop && (x & 1) && Math.abs(u) < 0.8) t = Math.max(0, t - 1);
      s.set(x, Math.round(vy - z + e * Math.sqrt(1 - u * u)), hoop ? HOOP[Math.min(3, t + 1)] : R[t]);
    }
  }
  s.ell(vx, vy - h, rx * 0.9, ry, (x, y, u, v) => (u * u + v * v > 0.55 ? HOOP[u < 0 ? 3 : 2] : (x & 3) === 0 ? R[2] : R[u < 0 ? 4 : 3]));
}

/** A tied sack of radius r world px standing at (cx, cy, z0). */
export function sack(s, cx, cy, z0, r = 4, R = SACKING) {
  const [vx, vy] = V(cx, cy, z0), rx = r * 1.35, ry = r * 1.15;
  s.ell(vx, vy - ry * 0.6, rx, ry, (x, y, u, v) => {
    const l = -0.55 * u - 0.65 * v;
    return R[l > 0.55 ? 4 : l > 0.15 ? 3 : l > -0.25 ? 2 : l > -0.6 ? 1 : 0];
  });
  const top = Math.round(vy - ry * 1.6);
  s.rect(vx - 1, top - 1, 3, 1, R[0]); s.rect(vx - 1, top - 3, 3, 2, R[3]); s.set(vx - 2, top - 3, R[4]); s.set(vx + 2, top - 3, R[2]);
}

const LV = 9;   // px a layer stands
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, 3 * LV + 5, [2, 2, 2, 2]); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), v = p && p.v | 0, s = new Surf(extent(p));
  // lots of 1 x 1 half-tile-deep cells; two pieces side by side in each
  for (let j = 0; j < h * 2; j++) for (let i = 0; i < w; i++) {
    const hh = h2(i + 31 * v, j, 11), kind = [0, 0, 0, 1, 1, 2, 2, 3][h2(i, j + 17 * v, 5) % 8];
    const R = CLOTH[(h2(i, j, v + 3) + i) % CLOTH.length];
    let n = 1 + (hh >>> 4) % 3;
    if (kind === 3) n = Math.min(n, 2);
    const x0 = i * 16 + 0.5, y0 = j * 8 + 0.5;
    for (let k = 0; k < n; k++) {
      const z = k * LV, top = k === n - 1;
      // the upper layer of a cask or sack lot sits on a crate course so it reads as stacked
      for (let a = 0; a < 2; a++) {
        const x = x0 + a * 7.75;
        if (top && k && a === 1 && (h2(i, j, k + v) & 3) === 0) continue;
        if (kind === 0) bale(s, x, y0, x + 7.25, y0 + 7, z, z + LV - 0.5, R);
        else if (kind === 1) crate(s, x, y0, x + 7.25, y0 + 7, z, z + LV - 0.5);
        else if (kind === 2) keg(s, x + 3.75, y0 + 3.75, z, 3.8, LV - 1);
        else if (k === 0 && n > 1) crate(s, x, y0, x + 7.25, y0 + 7, z, z + LV - 0.5);
        else sack(s, x + 3.75, y0 + 3.75, z, 4);
      }
    }
  }
  s.outline();
  s.blit(g, fx, fy);
}
