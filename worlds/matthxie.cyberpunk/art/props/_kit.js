// Shared helpers for the cyberpunk props, the craft and the movers: iso solids, flat planes, neon colour choice.
// World px are 16 a tile (view x = wx - wy, view y = (wx + wy) / 2 - z); the pivot is the tile centre unless a module says otherwise.
import { hex, dk, HEX } from '../px.js';
import { NEON_LIST } from '../palette.js';

export const view = (wx, wy, z = 0) => [Math.round(wx - wy), Math.round((wx + wy) / 2 - z)];
export const vOf = p => Math.abs((p && p.v) | 0);
/** The main neon colour: the style accent when valid, else NEON_LIST[v % 6]. */
export const accentOf = (p, style, shift = 0) =>
  style && typeof style.accent === 'string' && HEX.test(style.accent) ? hex(style.accent) : NEON_LIST[(vOf(p) + shift) % NEON_LIST.length];
export const hexOr = (s, d) => (typeof s === 'string' && HEX.test(s) ? hex(s) : d);
/** Neon pixel writer: glows at night, plain (slightly dimmed) by day. */
export const neonOf = (c, lit) => (x, y, col, a = 255) => (lit ? c.glow(x, y, col, a) : c.set(x, y, dk(col, 0.22), a));
/** A deco/plane cell value for a neon pixel: glows at night, dimmed by day. */
export const neonCell = (lit, col, a = 255) => (lit ? { col, glow: true, a } : { col: dk(col, 0.22), glow: false, a });
export const bounds = pts => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
/** Extent of a world box [wx0, wy0, wx1, wy1] up to z1 and down to z0, padded. */
export const boxExt = (wx0, wy0, wx1, wy1, z0, z1, pad = 2) => {
  const b = bounds([[wx0, wy0], [wx1, wy0], [wx0, wy1], [wx1, wy1]].flatMap(([x, y]) => [view(x, y, z0), view(x, y, z1)]));
  return [b[0] - pad, b[1] - pad, b[2] + pad + 1, b[3] + pad + 1];
};
export const rotOf = head => ROT[head] || ROT.E;
const ROT = { E: (a, b) => [a, b], S: (a, b) => [-b, a], W: (a, b) => [-a, -b], N: (a, b) => [b, -a] };
/**
 * A solid with a flat polygon footprint in local coords (a along the heading, b across), drawn back to front.
 *   head: E|S|W|N   a0..a1: length   hw: half width (number or fn(a))   z0..z1: height   off: [wx, wy] centre
 *   top, l, r: colours (top, the +y face (left, lit), the +x face (right, shaded))
 *   deco(face 'top'|'l'|'r', a, b, z, col) -> colour or null: overrides the colour at that point.
 */
export function prism(c, { head = 'E', a0, a1, hw, z0, z1, off = [0, 0], top, l, r, deco }) {
  const rot = ROT[head] || ROT.E, hwf = typeof hw === 'function' ? hw : () => hw;
  const inside = (a, b) => a >= a0 - 1e-6 && a <= a1 + 1e-6 && Math.abs(b) <= hwf(a) + 1e-6;
  const loc = (wx, wy) => { wx -= off[0]; wy -= off[1]; return head === 'S' ? [wy, -wx] : head === 'W' ? [-wx, -wy] : head === 'N' ? [-wy, wx] : [wx, wy]; };
  let mh = 0; for (let a = a0; a <= a1; a += 1) mh = Math.max(mh, hwf(a));
  const pts = [];
  for (let a = a0; a <= a1 + 1e-6; a += 0.5) for (let b = -mh; b <= mh + 1e-6; b += 0.5) {
    if (!inside(a, b)) continue;
    const [x, y] = rot(a, b); pts.push([x + off[0], y + off[1], a, b]);
  }
  pts.sort((p, q) => (p[0] + p[1]) - (q[0] + q[1]) || p[0] - q[0]);
  for (const [wx, wy, a, b] of pts) {
    const xo = !inside(...loc(wx + 0.5, wy)), yo = !inside(...loc(wx, wy + 0.5));
    for (let z = z0; z < z1; z++) {
      const isTop = z === z1 - 1;
      if (!isTop && !xo && !yo) continue;
      const face = isTop ? 'top' : yo ? 'l' : 'r';
      let col = isTop ? top : yo ? l : r;
      if (deco) col = deco(face, a, b, z, col, xo, yo) || col;
      const [x, y] = view(wx, wy, z);
      if (col.col) (col.glow ? c.glow : c.set).call(c, x, y, col.col, col.a ?? 255); else c.set(x, y, col);
    }
  }
}
export const box = (c, cx, cy, hx, hy, z0, z1, o) => prism(c, { head: 'E', a0: -hx, a1: hx, hw: hy, off: [cx, cy], z0, z1, ...o });
/** Colours of a solid from a 5-tone ramp. */
export const solid = R => ({ top: R[3], l: R[2], r: R[1] });
/** A vertical plane at constant wy (runs down-right), wx0..wx1, z0..z1. f(u, k) -> [r,g,b(,a)] or null, u px along, k px up.
 *  put(x, y, col, a) defaults to c.set; f may return { col, glow: true } to write with c.glow (use glowOn). */
export function planeY(c, wx0, wx1, wy, z0, z1, f) {
  for (let u = 0; wx0 + u <= wx1; u++) for (let k = 0; z0 + k < z1; k++) put(c, view(wx0 + u, wy, z0 + k), f(u, k));
}
/** A vertical plane at constant wx (runs down-left), wy0..wy1. */
export function planeX(c, wy0, wy1, wx, z0, z1, f) {
  for (let u = 0; wy0 + u <= wy1; u++) for (let k = 0; z0 + k < z1; k++) put(c, view(wx, wy0 + u, z0 + k), f(u, k));
}
/** A plane cell value: a colour, or { col, glow, a } for a pixel that glows at night. */
function put(c, [x, y], v) {
  if (!v) return;
  if (v.col) { (v.glow ? c.glow : c.set).call(c, x, y, v.col, v.a ?? 255); return; }
  c.set(x, y, v, v[3] ?? 255);
}
/** Soft ground shadow: a flat ellipse, translucent. */
export function shadow(c, cx, cy, rx, ry, a = 70) {
  for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
    const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
    if (d <= 1) c.set(cx + x, cy + y, [10, 6, 24], d > 0.55 ? Math.round(a * 0.55) : a);
  }
}
/** Every pixel in the top diamond of world rect [x0,x1]x[y0,y1] at height z: cb(x, y, wx, wy). */
export function topFill(c, x0, y0, x1, y1, z, cb) {
  const [ex0, ey0, ex1, ey1] = boxExt(x0, y0, x1, y1, z, z, 1);
  for (let y = ey0; y < ey1; y++) for (let x = ex0; x < ex1; x++) {
    const m = y + z, wx = x / 2 + m, wy = m - x / 2;
    if (wx < x0 || wx > x1 || wy < y0 || wy > y1) continue;
    cb(x, y, wx, wy);
  }
}
export const blinkOn = (t, rate = 1) => ((Math.floor((t || 0) * 2 * rate) & 1) === 0);
/** A thick straight bar between two 3D points [wx, wy, z], w px wide (steep bars widen in x, flat ones in y).
 *  cols: array of w colours (index k across the bar) or fn(k, t) -> colour. Written in order; draw far bars first. */
export function bar(c, A, B, w, cols) {
  const [x0, y0] = view(...A), [x1, y1] = view(...B), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1) * 2, steep = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t);
    for (let k = 0; k < w; k++) { const col = typeof cols === 'function' ? cols(k, t) : cols[Math.min(k, cols.length - 1)]; if (col) c.set(steep ? x + k : x, steep ? y : y + k, col); }
  }
}
