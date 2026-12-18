// A container block of the yard: four rows of containers across a 2-tile-deep bed, p.len slots along the quay's axis (p.dir
// 'x' or 'y'), stacked 1 to 4 high (lower at the ends, where the carriers pick). p.v & 7: the stack pattern; p.v & 8: a reefer
// block (white and teal refrigerated boxes with status lights, a power tower with plug cables at each end). Pivot: the
// footprint's NORTH corner.
import { canvasOf, hash01, ramp, lt } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, shadow, view, bar, boxExt, neonCell } from './_kit.js';

export const name = 'cblock';
export const frames = 1;
export const emissive = true;
const TIER = 5, MAXT = 4, TOWER = 26;
const COLS = ['#a8503c', '#3f7284', '#b8923a', '#4a7a58', '#8a6a48', '#6a5a8c', '#b86a30', '#5a6a9a'].map(ramp);
const REEF = ['#c8ccd8', '#d8dce4', '#3f8a94', '#c8ccd8'].map(ramp);
const lenOf = p => Math.max(1, Math.min(8, ((p && p.len) | 0) || Math.max((p && p.w) | 0, (p && p.h) | 0, 1)));
const dims = p => { const L = lenOf(p) * 16; return (p && p.dir) === 'y' ? [32, L] : [L, 32]; };
export function extent(p, style) { const [W, H] = dims(p); return boxExt(0, 0, W, H, -1, Math.max(MAXT * TIER, TOWER) + 4, 3); }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const v = (p && p.v) | 0, reefer = !!(v & 8), n = lenOf(p), alongX = (p && p.dir) !== 'y', c = canvasOf(...extent(p, style));
  const w = (a, b) => (alongX ? [a, b] : [b, a]);
  const [W, H] = dims(p), S = BODY.steel;
  shadow(c, ...view(W / 2, H / 2), Math.round((W + H) / 2), Math.round((W + H) / 5), 45);
  const slots = [];
  for (let i = 0; i < n; i++) for (let r = 0; r < 4; r++) {
    const a = i * 16 + 8, b = 4.5 + r * 7.7;
    const end = i === 0 || i === n - 1, h = hash01(v & 7, i, r, 5);
    let tiers = 1 + Math.floor(h * (end ? 2.4 : 4));
    if (reefer) tiers = Math.min(tiers, 3);
    if (hash01(v & 7, i, r, 11) < 0.08) tiers = 0;                  // a gap: a box just lifted out
    const [cx, cy] = w(a, b);
    slots.push({ cx, cy, i, r, tiers });
  }
  // back to front: a stack behind (smaller x + y) first
  slots.sort((p, q) => (p.cx + p.cy) - (q.cx + q.cy) || p.cx - q.cx);
  const tower = a0 => {
    const [tx, ty] = w(a0, 16), [hx, hy] = alongX ? [1.6, 15] : [15, 1.6];
    box(c, tx, ty, hx, hy, 0, 3, { top: S[3], l: S[2], r: S[1] });
    for (const b of [2, 30]) bar(c, [...w(a0, b), 0], [...w(a0, b), TOWER], 2, [S[3], S[1]]);
    for (const z of [10, 18, TOWER]) bar(c, [...w(a0, 2), z], [...w(a0, 30), z], 1, [S[4]]);
  };
  if (reefer) tower(0.5);
  for (const s of slots) {
    for (let k = 0; k < s.tiers; k++) {
      const R = reefer ? REEF[Math.floor(hash01(v, s.i, s.r, k, 3) * REEF.length)] : COLS[Math.floor(hash01(v, s.i, s.r, k, 3) * COLS.length)];
      const z0 = k * TIER, [hx, hy] = alongX ? [7, 3.2] : [3.2, 7], neon = NEON.cyan;
      box(c, s.cx, s.cy, hx, hy, z0, z0 + TIER, {
        top: R[3], l: R[2], r: R[1],
        deco: (f, a, b, z) => {
          const zz = z - z0, u = alongX ? a : b;
          if (f === 'top') return Math.floor(u + 20) % 5 === 0 ? R[2] : null;
          if (zz === 0) return R[0];
          if (reefer && zz === 2 && u > 5.6 && f === (alongX ? 'r' : 'l')) return neonCell(lit, hash01(v, s.i, s.r, k) > 0.85 ? [255, 70, 80] : [60, 255, 130], 200);
          return Math.floor(u + 20) % 2 === 0 ? lt(R[2], 0.08) : R[1];
        },
      });
    }
  }
  if (reefer) {
    tower(n * 16 - 0.5);
    // plug cables from each tower to the rows, lit cyan at night
    for (const a0 of [0.5, n * 16 - 0.5]) for (let r = 0; r < 4; r++) {
      const b = 4.5 + r * 7.7, [x0, y0] = view(...w(a0, b), 18), [x1, y1] = view(...w(a0 + (a0 < 8 ? 5 : -5), b), 9);
      for (let k = 0; k <= 6; k++) { const x = Math.round(x0 + (x1 - x0) * k / 6), y = Math.round(y0 + (y1 - y0) * k / 6 + Math.sin(Math.PI * k / 6) * 1.5); (lit ? c.glow : c.set).call(c, x, y, lit ? NEON.cyan : [40, 90, 110], lit ? 170 : 255); }
    }
  }
  c.outline();
  if (reefer) for (const a0 of [0.5, n * 16 - 0.5]) { const [x, y] = view(...w(a0, 16), TOWER + 2); (lit ? c.glow : c.set).call(c, x, y, NEON.mint); }
  c.flush(g, fx, fy, eg);
}
