// Shared building kit: iso boxes, window grids, neon helpers. Every building module draws with it.
// Tile = 32x16 px. Pivot = the footprint's north corner. Tile coords (tx, ty) run east-south / west-south.
// Faces: SW (plane ty = const, the lit west face), SE (plane tx = const, the shaded face), top (plane z = const).
import { canvasOf, ramp, hex, mix, dk, lt, hash01, iso, HEX } from './../px.js';
import { NEON, NEON_LIST, BODY, WINDOW_LIT } from './../palette.js';

export { canvasOf, ramp, hex, mix, dk, lt, hash01, iso, NEON, NEON_LIST, BODY, WINDOW_LIT };

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Normalised inputs: footprint 2..8, variant >= 0, tier 0..3, m = shorter side. A settlement with many homes (p.homes, one
 *  per session or so) draws as a higher tier: a busy engineer gets a taller skyline. */
export function dims(p) {
  const w = clamp(Math.round(p.w ?? 3), 2, 8), h = clamp(Math.round(p.h ?? 3), 2, 8);
  return { w, h, m: Math.min(w, h), v: Math.abs(Math.round(p.v ?? 0)), tier: clamp(Math.max(Math.round(p.tier ?? 0), Math.floor((p.homes | 0) / 4)), 0, 3), site: !!p.site };
}
/** Body height in px. */
export const bodyH = d => Math.min(360, 40 + 22 * d.m + 28 * d.tier + 14 * (d.v % 3));
export const accentOf = (d, style) => (style && typeof style.accent === 'string' && HEX.test(style.accent) ? hex(style.accent) : NEON_LIST[d.v % NEON_LIST.length]);
/** Sprite extent: `up` px above the ground pivot is everything above the body. */
export const extentOf = (d, up) => [-d.h * 16 - 4, -up - 4, d.w * 16 + 4, (d.w + d.h) * 8 + 3];

/** Inset (tiles) for setback fraction f in 0..1 on a side of n tiles: never thinner than ~45% of the side (min 1 tile). */
export const inset = (n, f) => 0.06 + f * Math.max(0, (n - Math.max(1, 0.45 * n)) / 2 - 0.06);

// ---- faces -------------------------------------------------------------------------------------------------
// fn(u, v, x, y): u = px along the face from its left end, v = px above z0, (x, y) = pixel position.
export function faceSW(tx0, tx1, ty, z0, z1, fn) {
  const xa = Math.round((tx0 - ty) * 16), xb = Math.round((tx1 - ty) * 16);
  for (let x = xa; x < xb; x++) {
    const gy = Math.floor((tx0 + ty) * 8 + (x - xa) / 2);
    for (let z = Math.ceil(z0); z < z1; z++) fn(x - xa, z - Math.ceil(z0), x, gy - 1 - z);
  }
}
export function faceSE(tx, ty0, ty1, z0, z1, fn) {
  const xa = Math.round((tx - ty1) * 16), xb = Math.round((tx - ty0) * 16);
  for (let x = xa; x < xb; x++) {
    const gy = Math.floor((tx + ty1) * 8 - (x - xa) / 2);
    for (let z = Math.ceil(z0); z < z1; z++) fn(x - xa, z - Math.ceil(z0), x, gy - 1 - z);
  }
}
/** Top diamond. fn(x, y, rimW, rimE): rim flags for the two front edges. */
export function topFace(tx0, ty0, tx1, ty1, z, fn) {
  const xa = Math.round((tx0 - ty1) * 16), xb = Math.round((tx1 - ty0) * 16), ya = Math.round((tx0 + ty0) * 8), yb = Math.round((tx1 + ty1) * 8);
  for (let sy = ya; sy <= yb; sy++) for (let sx = xa; sx < xb; sx++) {
    const X = sx + 0.5, Y = sy + 0.5, tx = (X / 16 + Y / 8) / 2, ty = (Y / 8 - X / 16) / 2;
    if (tx < tx0 || tx >= tx1 || ty < ty0 || ty >= ty1) continue;
    fn(sx, sy - z, ty1 - ty < 0.1, tx1 - tx < 0.1, tx, ty);
  }
}

/** A solid box. o: rp (ramp), W / E (face painters, see winFn), top (fn(x,y,tx,ty) or colour), rim (bool, default true). */
export function box(c, b, o) {
  const { x0, y0, x1, y1, z0, z1 } = b, rp = o.rp;
  topFace(x0, y0, x1, y1, z1, (x, y, rW, rE, tx, ty) => {
    if (typeof o.top === 'function') c.set(x, y, o.top(x, y, tx, ty)); else c.set(x, y, o.top || ((rW || rE) && o.rim !== false ? rp[4] : rp[3]));
  });
  const h = z1 - z0;
  faceSW(x0, x1, y1, z0, z1, o.W ? (u, v, x, y) => o.W(u, v, x, y, h) : (u, v, x, y) => c.set(x, y, v === h - 1 ? rp[3] : u === 0 ? rp[3] : rp[2]));
  faceSE(x1, y0, y1, z0, z1, o.E ? (u, v, x, y) => o.E(u, v, x, y, h) : (u, v, x, y) => c.set(x, y, v === h - 1 ? rp[2] : rp[1]));
}

/**
 * Window grid painter for a face. o: wall, edge, len (face px), lit, seed, face (0 SW / 1 SE), cw, ch (cell), ww, wh (window),
 * ox, oy (offset), litFrac, tones (weights over WINDOW_LIT), glassR (ramp of unlit glass), ac (share of cells that hold an AC unit).
 */
export function winFn(c, o) {
  const { wall, edge = wall, len = 1e9, lit, seed = 0, face = 0, cw = 6, ch = 8, ww = 3, wh = 4, ox = 2, oy = 3, litFrac = 0.5,
    tones = [0.5, 0.35, 0.15], glassR = BODY.glass, ac = 0, steel = BODY.steel, h = 1e9, topPad = 2 } = o;
  return (u, v, x, y) => {
    c.set(x, y, u === 0 ? edge : wall);
    const a = u - ox, b = v - oy;
    if (a < 0 || b < 0 || u >= len - 2 || v >= h - topPad) return;
    const i = Math.floor(a / cw), j = Math.floor(b / ch), lu = a - i * cw, lv = b - j * ch;
    if (lu >= ww || lv >= wh) return;
    if (ac && hash01(seed, i, j, face + 3) < ac) { c.set(x, y, lv === wh - 1 ? steel[3] : lu === (ww >> 1) && lv === (wh >> 1) ? steel[0] : steel[2]); return; }
    if (lit && hash01(seed, i, j, face) < litFrac) {
      const r = hash01(seed, i, j, 9 + face), k = r < tones[0] ? 0 : r < tones[0] + tones[1] ? 1 : 2, t = WINDOW_LIT[k];
      c.glow(x, y, lv === 0 ? t[0] : lu === 0 && lv === wh - 1 && hash01(seed, i, j, 5) > 0.55 ? t[2] : t[1]);
      return;
    }
    const top = lv === wh - 1 || (lu === lv && wh > 3 && hash01(seed, i, j, 6) > 0.5);
    c.set(x, y, lit ? glassR[top ? 2 : 1] : glassR[top ? 3 : 2]);
  };
}

// ---- neon and lines ------------------------------------------------------------------------------------------
/** A neon pixel: glows at night, a dimmer plain pixel by day. */
export function neon(c, lit, x, y, col, a = 255) { if (lit) c.glow(x, y, col, a); else c.set(x, y, dk(col, 0.25), a); }
/** Soft light round a pixel (night only; goes into both buffers so it shows over the veil). */
export function halo(c, lit, x, y, col, a = 46) { if (!lit) return; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c.glow(x + i, y + j, col, a); }
/** Bresenham line; fn(x, y) per pixel. */
export function line(x0, y0, x1, y1, fn) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    fn(x0, y0);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}
/** Neon strip along the top front edges of a box (both visible faces). */
export function rimNeon(c, lit, b, col, zOff = 1) {
  const f = (u, v, x, y) => { neon(c, lit, x, y, col); };
  faceSW(b.x0, b.x1, b.y1, b.z1 - zOff, b.z1 - zOff + 1, f);
  faceSE(b.x1, b.y0, b.y1, b.z1 - zOff, b.z1 - zOff + 1, f);
}
/** Vertical neon line on a box corner (tx, ty), from z0 to z1. */
export function cornerNeon(c, lit, tx, ty, z0, z1, col) {
  const [x, y] = iso(tx, ty, 0);
  for (let z = Math.ceil(z0); z < z1; z++) neon(c, lit, Math.round(x), y - 1 - z, col);
}
/** Draw a bitmap (rows of '#' and '.') on a SW face region by (u, v); returns a painter piece. */
export function bitmapAt(rows, scale) {
  const hh = rows.length, ww = rows[0].length;
  return (a, b) => { const i = Math.floor(a / scale), j = hh - 1 - Math.floor(b / scale); return i >= 0 && i < ww && j >= 0 && j < hh && rows[j][i] === '#'; };
}
/** Light points on the two front faces, spread at the given heights (for anchors). */
export function windowPoints(b, zs) {
  return zs.slice(0, 6).map((z, i) => (i % 2 ? iso(b.x1, b.y0 + (b.y1 - b.y0) * (0.3 + 0.1 * i), z) : iso(b.x0 + (b.x1 - b.x0) * (0.3 + 0.1 * i), b.y1, z)));
}
