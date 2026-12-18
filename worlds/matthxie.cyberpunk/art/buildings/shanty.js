// Container shanty: shipping containers stacked 1-3 high and offset, corrugated sides, patched roofs, a tarp, ladders,
// cables and a hand-painted neon scrap sign.
import { canvasOf, ramp, hash01, iso, clamp, BODY, WINDOW_LIT, dims, core01, accentOf, extentOf, box, neon, halo, line, swAt, seAt, textRun } from './kit.js';

export const name = 'shanty';
export const frames = 1;
export const emissive = true;

const LV = 9, UP = 56, CL = 1.4, CW = 0.75;
const COLS = ['#9a4a38', '#3f6a8c', '#5f7a4a', '#b08a3c', '#6a6e7a', '#8c3f58'].map(ramp);
const TARPS = ['#2f7fd0', '#d8742a', '#3fa68a'].map(ramp);
export function extent(p, style) { return extentOf(dims(p), UP); }

function slots(p, d) {
  const nx = Math.max(1, Math.round((d.w - 0.2) / (CL + 0.1))), ny = Math.max(1, Math.round((d.h - 0.2) / (CW + 0.1))), out = [], cr = core01(p);
  const cl = (d.w - 0.2) / nx - 0.1, cw = (d.h - 0.2) / ny - 0.1, spare = 0, sy = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const r = hash01(d.v, i, j, 40);
    if (r < 0.14 && out.length >= 1 && i + j > 0) continue;
    const n = 1 + (hash01(d.v, i, j, 41) > 0.5 + 0.3 * cr ? 1 : 0) + (hash01(d.v, i, j, 42) > 0.82 + 0.1 * cr ? 1 : 0);
    out.push({ i, j, n: out.length === 1 && n < 2 ? 2 : n, cl, cw, x: 0.1 + spare + i * (cl + 0.1), y: 0.1 + sy + j * (cw + 0.1) });
  }
  return out.sort((a, b) => a.i + a.j - b.i - b.j || a.j - b.j);
}

function container(c, lit, b, col, seed, tarp) {
  const L = (b.x1 - b.x0) * 16, E = (b.y1 - b.y0) * 16, T = tarp;
  box(c, b, {
    rp: col,
    top: (x, y, tx, ty) => {
      if (T) return (Math.floor(tx * 16 + ty * 16)) % 5 === 0 ? T[1] : T[3];
      const k = hash01(seed, Math.floor(tx * 5), Math.floor(ty * 5));
      return k > 0.82 ? BODY.steel[2] : k > 0.7 ? col[1] : Math.floor(tx * 16) % 2 ? col[3] : col[2];
    },
    W: (u, v, x, y, h) => {
      let k = v === h - 1 ? 3 : v === 0 ? 0 : u === 0 || u === L - 1 ? 3 : u % 3 === 0 ? 1 : 2;
      let cc = col[k];
      if (T && v > h - 4) cc = T[v === h - 1 ? 3 : 2];
      else if (hash01(seed, u >> 2, v >> 2, 5) > 0.86 && v > 1) cc = BODY.steel[k > 1 ? 2 : 1];   // patch plate
      c.set(x, y, cc);
      if (u > 6 && u < 11 && v > 3 && v < 7 && hash01(seed, 7) > 0.55) { if (lit) c.glow(x, y, WINDOW_LIT[Math.floor(hash01(seed, 8) * 3)][v === 4 ? 0 : 1]); else c.set(x, y, BODY.glass[2]); }
    },
    E: (u, v, x, y, h) => {
      const k = v === h - 1 ? 2 : v === 0 ? 0 : u === 0 || u === E - 1 ? 2 : u % 5 === 2 ? 0 : 1;
      c.set(x, y, k === 0 ? col[0] : col[k]);
      if (u === E >> 1 || (u === 3 && v > 3 && v < 6)) c.set(x, y, BODY.steel[v % 3 ? 2 : 3]);   // door seam and bars
    },
  });
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, UP)), acc = accentOf(d, style), s = slots(p, d), tops = [];
  const tarpAt = Math.floor(hash01(d.v, 50) * s.length), tall = s.reduce((m, q, i) => (q.n > s[m].n || (q.n === s[m].n && hash01(d.v, i, 52) > 0.5) ? i : m), 0);
  s.forEach((q, si) => {
    let top = null;
    for (let l = 0; l < q.n; l++) {
      const off = l === 0 ? 0 : (hash01(d.v, si, l, 43) - 0.5) * 0.5, x0 = clamp(q.x + off, 0.08, d.w - 0.08 - q.cl), y0 = q.y;
      const b = { x0, x1: x0 + q.cl, y0, y1: y0 + q.cw, z0: l * LV, z1: (l + 1) * LV };
      container(c, lit, b, COLS[Math.floor(hash01(d.v, si, l, 44) * COLS.length)], d.v * 13 + si * 3 + l, si === tarpAt && l === q.n - 1 ? TARPS[d.v % 3] : null);
      top = b;
    }
    tops.push(top);
    // ladder on the east end, up the whole stack
    if (hash01(d.v, si, 45) > 0.45) for (let z = 1; z < top.z1; z++) { const [x, y] = seAt(top, 3, z); c.set(x, y, BODY.steel[3]); c.set(x + 3, y, BODY.steel[3]); if (z % 3 === 0) { c.set(x + 1, y, BODY.steel[4]); c.set(x + 2, y, BODY.steel[4]); } }
    if (hash01(d.v, si, 46) > 0.6) { const [x, y] = iso(top.x0 + 0.4, top.y0 + 0.3, top.z1); for (let k = 0; k < 5; k++) c.set(x, y - k, BODY.steel[2]); neon(c, lit, x, y - 5, hash01(d.v, si, 47) > 0.5 ? [255, 90, 70] : [255, 200, 90]); }   // pipe vent / lamp
  });
  // cables between neighbouring tops
  for (let i = 0; i + 1 < tops.length; i++) {
    if (hash01(d.v, i, 48) < 0.45 || tops[i].y0 !== tops[i + 1].y0) continue;
    const a = tops[i], b = tops[i + 1], [x0, y0] = iso(a.x1 - 0.1, a.y0 + 0.3, a.z1), [x1, y1] = iso(b.x0 + 0.1, b.y0 + 0.3, b.z1), mx = (x0 + x1) / 2, my = Math.max(y0, y1) + 3;
    const col = dk3(BODY.slate[0]);
    line(x0, y0, mx, my, (x, y) => c.set(x, y, col)); line(mx, my, x1, y1, (x, y) => c.set(x, y, col));
    if (hash01(d.v, i, 49) > 0.5) neon(c, lit, Math.round(mx), my - 1, hash01(d.v, i, 51) > 0.5 ? NEON_G : acc);
  }
  // scrap sign: two posts and a plank, hand-painted in neon
  const T = tops[tall], [sx, sy] = swAt(T, 3, T.z1);
  for (let k = 0; k < 7; k++) { c.set(sx + 1, sy + 1 - k, BODY.steel[2]); c.set(sx + 17, sy + 9 - k, BODY.steel[2]); }
  for (let i = 0; i < 18; i++) for (let j = 0; j < 7; j++) c.set(sx + i, sy - 7 + (i >> 1) + j - 0, j === 0 ? BODY.steel[3] : [58, 44, 40]);
  textRun(c, lit, sx + 2, sy - 6, 14, d.v + 3, acc, 1, 4);
  halo(c, lit, sx + 8, sy - 3, acc, 30);
  c.outline();
  c.flush(g, fx, fy, eg);
}
const dk3 = c => [c[0] * 0.8, c[1] * 0.8, c[2] * 0.9], NEON_G = [120, 255, 150];
export function anchors(p, style) {
  const d = dims(p), s = slots(p, d), top = Math.max(LV, ...s.map(q => q.n * LV));
  return { door: iso(d.w / 2, d.h - 0.2, 3), ridge: iso(d.w / 2, d.h / 2, top), windows: [iso(d.w * 0.3, d.h - 0.2, 5), iso(d.w * 0.5, d.h - 0.2, 5), iso(d.w * 0.7, d.h - 0.2, 5)] };
}
