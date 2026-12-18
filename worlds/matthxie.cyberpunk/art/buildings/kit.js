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

// ---- city classes: shared helpers ------------------------------------------------------------------------------
/** Core position 0 (centre) .. 1 (edge). */
export const core01 = p => clamp(Number.isFinite(p.core) ? p.core : 0.5, 0, 1);
/** Height in [lo, hi]: mostly the variant, a little lift toward the centre. */
export function spanH(p, lo, hi, salt = 0) {
  const d = dims(p), r = 0.78 * hash01(d.v, 77, salt) + 0.22 * (1 - core01(p));
  return Math.round(lo + (hi - lo) * clamp(r, 0, 1));
}
/** Sprite pixel on a SW face of box b at (u px along from its left end, v px above z0), and the same on a SE face. */
export const swAt = (b, u, v) => { const [x, y] = iso(b.x0 + u / 16, b.y1, v); return [x, y - 1]; };
export const seAt = (b, u, v) => { const [x, y] = iso(b.x1, b.y1 - u / 16, v); return [x, y - 1]; };
/** Hand-lettered sign: n px of text-like dots, flat on a face (dir 1 = SW slope, -1 = SE slope). */
export function textRun(c, lit, x, y, n, seed, col, dir = 1, hgt = 3, a = 255) {
  for (let i = 0; i < n; i++) {
    if (i % 4 === 3) continue;
    for (let j = 0; j < hgt; j++) if (hash01(seed, i >> 2, j, i & 3) > 0.35) neon(c, lit, x + i, y + j + (dir > 0 ? i >> 1 : -(i >> 1)), col, a);
  }
}
/** Tall vertical neon glyph strip on a SW face (tx0..tx1 along the face at ty, z0..z1). */
export function glyphStrip(c, lit, tx0, tx1, ty, z0, z1, seed, col) {
  faceSW(tx0 - 0.1, tx1 + 0.1, ty, z0 - 2, z1 + 2, (u, v, x, y) => c.set(x, y, dk(BODY.slate[0], 0.2)));
  faceSW(tx0, tx1, ty, z0, z1, (u, v, x, y) => {
    const gi = Math.floor(v / 9), lv = v % 9, pat = Math.floor(hash01(seed, gi, 11) * 4);
    if (lv === 8) return;
    const on = pat === 0 ? (u < 3 || lv < 2 || (lv > 5 && u > 2)) : pat === 1 ? (u === 2 || lv === 3 || lv === 7) : pat === 2 ? (lv < 2 || lv === 4 || (u < 2 && lv < 8)) : (lv > 5 || u > 3 || lv === 2);
    if (on) neon(c, lit, x, y, hash01(seed, gi, 12) > 0.8 ? NEON.white : col);
  });
}
/** Zig-zag steel stair with landings, as a face mask: 0 none, 1 landing, 2 stair, 3 rail. a, wd: u start and width; z0, n, fh: base, flights, flight height. */
export function escapeAt(u, v, a, wd, z0, n, fh) {
  const lu = u - a, lv = v - z0;
  if (lu < 0 || lu >= wd || lv < 0 || lv > n * fh) return 0;
  const s = Math.floor(lv / fh), r = lv - s * fh;
  if (r === 0) return 1;
  if (s >= n) return 0;
  if (r < 4 && (lu === 0 || lu === wd - 1)) return 3;
  const t = (s % 2 ? wd - 1 - lu : lu) / (wd - 1);
  return Math.abs(r - t * fh) < 0.8 ? 2 : 0;
}
export const escapeCol = m => (m === 1 ? [200, 206, 222] : m === 2 ? [150, 158, 180] : [96, 104, 128]);

const TANK = ramp('#7a4e3a');
/** Pixel ellipse (rx, ry) at (cx, cy): fn(x, y, nx, ny) with nx, ny in -1..1. */
export function ellipse(cx, cy, rx, ry, fn) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const nx = x / (rx + 0.5), ny = y / (ry + 0.5); if (nx * nx + ny * ny <= 1) fn(cx + x, cy + y, nx, ny); }
}
/**
 * Rooftop clutter on a roof b ({x0, y0, x1, y1, z1}, tiles and px). kind: 'tank' | 'hvac' | 'antenna' | 'helipad' | 'fan'.
 * Everything stays inside the roof rectangle.
 */
export function roofClutter(c, lit, b, kind, seed, acc = NEON.cyan) {
  const wx = b.x1 - b.x0, wy = b.y1 - b.y0, z = b.z1;
  const at = (fx, fy) => iso(b.x0 + wx * fx, b.y0 + wy * fy, z);
  if (kind === 'tank') {
    const [x, y] = at(0.3 + 0.35 * hash01(seed, 1), 0.3 + 0.35 * hash01(seed, 2));
    for (const dx of [-3, 3]) for (let k = 0; k < 4; k++) c.set(x + dx, y - k + 1, BODY.steel[1]);
    for (let j = 0; j < 7; j++) for (let i = -4; i <= 4; i++) c.set(x + i, y - 4 - j, i < -1 ? TANK[3] : i < 2 ? TANK[2] : i < 4 ? TANK[1] : TANK[0]);
    for (let j = 0; j < 7; j += 2) for (let i = -4; i <= 4; i++) if (i > -4) c.set(x + i, y - 4 - j, TANK[0]);
    ellipse(x, y - 11, 4, 2, (px, py, nx, ny) => c.set(px, py, ny > 0.2 ? TANK[3] : TANK[4]));
    c.set(x, y - 15, BODY.steel[3]); c.set(x, y - 14, BODY.steel[3]);
  } else if (kind === 'hvac') {
    const n = 1 + (hash01(seed, 3) > 0.45 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const fx = 0.12 + 0.4 * k + 0.2 * hash01(seed, 4 + k), fy = 0.15 + 0.4 * hash01(seed, 6 + k), s = Math.min(0.45, wx * 0.3, wy * 0.35);
      const bx = { x0: b.x0 + wx * fx, y0: b.y0 + wy * fy, x1: b.x0 + wx * fx + s, y1: b.y0 + wy * fy + s * 0.8, z0: z, z1: z + 5 + k * 2 };
      box(c, bx, { rp: BODY.steel, top: (x, y, tx, ty) => (((x + y) & 1) ? BODY.steel[3] : BODY.steel[4]), W: (u, v, x, y) => c.set(x, y, v % 2 === 0 && u > 1 ? BODY.steel[1] : BODY.steel[2]) });
    }
  } else if (kind === 'antenna') {
    const [x, y] = at(0.5, 0.5), hgt = 18 + Math.floor(hash01(seed, 5) * 14);
    for (let k = 0; k < hgt; k++) c.set(x, y - k, BODY.steel[k % 7 < 3 ? 3 : 2]);
    for (const [k, w] of [[hgt - 4, 3], [hgt - 9, 2], [hgt - 14, 4]]) for (let i = -w; i <= w; i++) if (k > 3) c.set(x + i, y - k, BODY.steel[3]);
    neon(c, lit, x, y - hgt, [255, 60, 70]); halo(c, lit, x, y - hgt, [255, 60, 70], 60);
  } else if (kind === 'helipad') {
    const r = Math.min(wx, wy) * 0.42, [x, y] = at(0.5, 0.5), rx = Math.round(r * 22), ry = Math.round(r * 11);
    ellipse(x, y, rx, ry, (px, py, nx, ny) => c.set(px, py, nx * nx + ny * ny > 0.72 ? [226, 184, 60] : BODY.slate[1]));
    const hx = Math.max(2, Math.round(rx * 0.32)), hy = Math.max(1, Math.round(ry * 0.45));
    for (let j = -hy; j <= hy; j++) { c.set(x - hx, y + j, NEON.white); c.set(x + hx, y + j, NEON.white); }
    for (let i = -hx; i <= hx; i++) c.set(x + i, y, NEON.white);
    for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; neon(c, lit, x + Math.round(Math.cos(a) * (rx + 0.5)), y + Math.round(Math.sin(a) * (ry + 0.5)), k % 2 ? NEON.white : [255, 120, 60]); }
  } else {   // fan: a drum with a cross of blades
    const [x, y] = at(0.3 + 0.4 * hash01(seed, 8), 0.4 + 0.3 * hash01(seed, 9));
    for (let j = 0; j < 3; j++) for (let i = -3; i <= 3; i++) c.set(x + i, y - j, i < 0 ? BODY.steel[3] : BODY.steel[1]);
    ellipse(x, y - 3, 3, 2, (px, py, nx, ny) => c.set(px, py, (px === x || py === y - 3) ? BODY.steel[0] : BODY.steel[4]));
  }
}

/** Glass curtain wall painter for a face: mullion grid, floors that light up together, a diagonal sheen by day. pal: a ramp. */
export function curtainWall(c, lit, pal, fc, seed, len) {
  const mull = fc ? pal[0] : pal[1];
  return (u, v, x, y, h) => {
    const i = u >> 2, j = Math.floor(v / 5), lu = u & 3, lv = v % 5;
    if (u === 0 || v >= h - 1) { c.set(x, y, v >= h - 1 ? BODY.steel[fc ? 3 : 4] : pal[fc ? 2 : 3]); return; }
    if (lu === 3 || lv === 4 || u >= len - 1) { c.set(x, y, lv === 4 && !fc ? pal[1] : mull); return; }
    if (lit && hash01(seed, j, 90) < 0.55 && hash01(seed, i, j, fc) < 0.82) { const t = WINDOW_LIT[Math.floor(hash01(seed, j, 91) * 3)]; c.glow(x, y, lv === 0 ? t[0] : t[1]); return; }
    const sheen = (u + v * 2) % 29 < 3 ? 1 : 0;
    c.set(x, y, lit ? pal[sheen] : pal[Math.min(4, (fc ? 2 : 3) + sheen)]);
  };
}
/** Podium painters {W, E} for a box of gp px: lit lobby band below, windowed floors above. */
export function podiumFaces(c, lit, seed, gp, b) {
  const con = BODY.concrete, pl = (b.x1 - b.x0) * 16, pe = (b.y1 - b.y0) * 16, lobby = lit ? [255, 200, 120] : [120, 150, 178];
  const win = (fc, wall, len) => winFn(c, { wall, edge: wall, lit, seed, face: fc, cw: 6, ch: 7, ww: 4, wh: 3, ox: 3, oy: 17, len, topPad: 2 });
  return {
    W: (u, v, x, y, h) => {
      if (v > 1 && v < 15 && u > 2 && u < pl - 2 && u % 9 !== 0) { neon(c, lit, x, y, v < 3 ? dk(lobby, 0.3) : lobby, 235); return; }
      if (v === 15 || v === h - 1) { c.set(x, y, con[4]); return; }
      win(0, con[2], pl)(u, v, x, y);
    },
    E: (u, v, x, y, h) => {
      if (v > 1 && v < 15 && u > 2 && u < pe - 2 && u % 9 !== 0) { neon(c, lit, x, y, dk(lobby, 0.25), 200); return; }
      win(1, con[1], pe)(u, v, x, y);
      if (v === 15 || v === h - 1) c.set(x, y, con[3]);
    },
  };
}
