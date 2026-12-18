// Low-rise walk-up: 3-5 storeys of brick or stained concrete, a zig-zag fire escape, wall AC units, laundry lines,
// a small shop with a dim sign at street level and sometimes a water tank on the roof.
import { canvasOf, ramp, hash01, iso, clamp, BODY, NEON_LIST, dims, spanH, accentOf, extentOf, box, winFn, neon, line, swAt, seAt, textRun, escapeAt, escapeCol, roofClutter, windowPoints, dk } from './kit.js';

export const name = 'walkup';
export const frames = 1;
export const emissive = true;

const GF = 16, FH = 12, UP = 24;
const WALLS = ['#7a4638', '#6b6a74', '#85704f'].map(ramp);
const LAUNDRY = [[255, 90, 110], [255, 214, 90], [240, 240, 250], [90, 200, 255], [120, 230, 160]];
const storeys = p => clamp(Math.round((spanH(p, 40, 80, 1) - GF) / FH), 2, 5);
const bodyOf = (p, d) => ({ x0: 0.1, y0: 0.1, x1: d.w - 0.1, y1: d.h - 0.1, z0: 0, z1: GF + FH * storeys(p) });
export function extent(p, style) { const d = dims(p); return extentOf(d, bodyOf(p, d).z1 + UP); }

function wall(c, lit, d, pal, face, len, n, shopAt) {
  const sh = face ? 1 : 2, seed = d.v * 7 + face;
  const brick = pal === WALLS[0];
  return (u, v, x, y, h) => {
    const bc = brick ? ((v + (u >> 3)) % 3 === 0 ? pal[sh - 1] : (u + (v & 1) * 4) % 8 === 0 ? pal[sh - 1] : pal[sh]) : (hash01(seed, u >> 3, v >> 2) > 0.8 ? pal[sh - 1] : pal[sh]);
    const stain = hash01(seed, u >> 1, 3) > 0.7 && v > h - 14 - (hash01(seed, u >> 1, 4) * 12 | 0) && v < h - 2;
    if (v < GF) {   // shop front
      const sw = Math.floor(len * 0.62), x0 = 3;
      c.set(x, y, v < 2 ? pal[0] : pal[sh]);
      if (face || u < x0 || u > len - 3) return;
      if (v >= 12 && v < 14 && u > 1 && u < sw + 6) { c.set(x, y, [[200, 70, 70], [225, 225, 225]][((u >> 2) + shopAt) & 1].map(k => k * (sh === 2 ? 1 : 0.7))); return; }   // awning
      if (v >= 14 && v < 17 && u > 2 && u < sw + 4) { c.set(x, y, pal[0]); if (v === 15 && hash01(seed, u >> 1, 70) > 0.35 && u > 4 && u < sw + 2) neon(c, lit, x, y, NEON_LIST[(d.v + 2) % 6], 150); return; }
      if (v >= 2 && v < 11 && u >= x0 && u < sw) { if (lit) c.glow(x, y, v > 8 || (u + v) % 7 === 0 ? [255, 226, 150] : [250, 180, 90], 235); else c.set(x, y, v > 8 ? BODY.glass[3] : BODY.glass[2]); return; }
      if (v >= 2 && v < 11 && u > sw + 2 && u < sw + 7) c.set(x, y, lit ? BODY.slate[1] : BODY.steel[1]);   // door
      return;
    }
    c.set(x, y, stain ? pal[sh - 1] : bc);
    if (v >= h - 3) { c.set(x, y, v === h - 1 ? pal[4] : v === h - 3 ? pal[0] : pal[3]); return; }   // cornice
    winFn(c, { wall: stain ? pal[sh - 1] : bc, edge: pal[sh + 1] ?? pal[4], len, lit, seed, face, cw: 8, ch: FH, ww: 4, wh: 6, ox: 3, oy: 3, litFrac: 0.42, ac: 0.1, h: h - GF, topPad: 2 })(u, v - GF, x, y);
  };
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), b = bodyOf(p, d), n = storeys(p), c = canvasOf(...extentOf(d, b.z1 + UP)), pal = WALLS[d.v % 3];
  const lenW = Math.round((b.x1 - b.x0) * 16), lenE = Math.round((b.y1 - b.y0) * 16), escU = lenW - 18;
  box(c, b, { rp: pal, top: (x, y, tx, ty) => (tx > b.x1 - 0.13 || ty > b.y1 - 0.13 ? BODY.concrete[4] : Math.floor(tx * 8) % 2 ? BODY.concrete[2] : BODY.concrete[3]), W: wall(c, lit, d, pal, 0, lenW, n, d.v), E: wall(c, lit, d, pal, 1, lenE, n, d.v) });
  // zig-zag fire escape on the lit face
  const esc = (u, v, x, y) => { const m = escapeAt(u, v, escU, 12, GF, n - 1, FH); if (m) c.set(x, y, escapeCol(m)); };
  for (let u = 0; u < lenW; u++) for (let v = GF; v < b.z1; v++) { const [x, y] = swAt(b, u, v); esc(u, v, x, y + 0); }
  // laundry lines
  for (let k = 0; k < 2; k++) {
    if (hash01(d.v, k, 60) < 0.35 || n < 3) continue;
    const v0 = GF + FH * (1 + k) + 7, u0 = 4 + Math.floor(hash01(d.v, k, 61) * 6), u1 = Math.min(escU - 3, u0 + 16), [xa, ya] = swAt(b, u0, v0), [xb, yb] = swAt(b, u1, v0 + 1);
    line(xa, ya, xb, yb, (x, y) => c.set(x, y, [150, 150, 165]));
    for (let x = xa + 2; x < xb; x += 3) { const y = ya + Math.round((x - xa) / 2) + 1, col = LAUNDRY[Math.floor(hash01(x, k, d.v, 63) * 5)]; c.set(x, y, col); c.set(x, y + 1, col); }
  }
  // roof
  const r = hash01(d.v, 62);
  roofClutter(c, lit, b, r < 0.45 ? 'tank' : r < 0.8 ? 'hvac' : 'fan', d.v, accentOf(d, style));
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), b = bodyOf(p, d);
  return { door: iso(b.x0 + (b.x1 - b.x0) * 0.72, b.y1, 4), ridge: iso(d.w / 2, d.h / 2, b.z1), windows: windowPoints(b, [8, GF + 6, GF + FH + 6, GF + 2 * FH + 6, GF + 3 * FH + 6].map(z => Math.min(z, b.z1 - 4))) };
}
