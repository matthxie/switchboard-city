// Hover barge for a pull request: a flat dark hull floating 4 px above the water on cyan and magenta thrusters, a bridge
// cabin at the stern, six cargo slots for p.crates pods, and a status light in p.flag colour on the mast. On the water
// under it (all inside its footprint, which the quay keeps on open water): a broken reflection of the hull, a faint cyan
// glow of its lift field that fades out with no edge, the thruster glow and a few wake ripples; the hull's bottom band is
// dark (its waterline read).
// p: { head: 'E'|'S'|'W'|'N', accent?, flag?: hex, crates?: 0..6, hl?: bool, v? }. Pivot: the hull centre at water level.
import { canvasOf, hex, hash01, lt, dk, HEX } from '../px.js';
import { BODY, NEON, WINDOW_LIT } from '../palette.js';
import { prism, rotOf, view, hexOr, neonCell } from '../props/_kit.js';

export const name = 'barge';
export const frames = 1;
export const emissive = true;
export const len = 2;          // keel length in tiles
const HOVER = 4, THICK = 5;
export function extent(p, style) { return [-30, -42, 30, 24]; }
const HEADS = ['E', 'S', 'W', 'N'];
const hw = a => (a > 6 ? Math.max(2, 6 - (a - 6) * 0.4) : 6);
const PODS = [BODY.teal, BODY.plum, BODY.steel, BODY.slate, BODY.teal, BODY.plum];
const SLOTS = [[-3.5, -2.6], [-3.5, 2.6], [2, -2.6], [2, 2.6], [7.5, -2.4], [7.5, 2.4]];   // [a, b]
const LIGHTS = [[0, 255, 200], [198, 255, 61], [255, 179, 71]];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const head = HEADS.includes(p && p.head) ? p.head : 'S', rot = rotOf(head), R = BODY.hull;
  const acc = hexOr(p && p.accent, style && style.accent ? hexOr(style.accent, NEON.cyan) : NEON.cyan), flag = hexOr(p && p.flag, null);
  const crates = Math.max(0, Math.min(6, (p && p.crates) | 0)), hl = !!(p && p.hl);
  const c = canvasOf(...extent(p, style)), neon = neonCell(lit, acc);
  const at = (a, b, z = 0) => { const [x, y] = rot(a, b); return view(x, y, z); };
  // the hull mirrored in the water below its keel (every other row: a broken reflection), its neon stripe a little brighter
  for (let a = -16; a <= 16; a += 0.5) for (let b = -6; b <= 6; b += 0.5) {
    if (Math.abs(b) > hw(a)) continue;
    for (let k = 0; k < THICK; k++) {
      const [x, y] = at(a, b, -(HOVER + k));
      if (y & 1) continue;
      if (k === 2) (lit ? c.glow : c.set).call(c, x, y, acc, lit ? 46 : 38); else c.set(x, y, R[2], 30);
    }
  }
  // the lift field on the water under the hull: a faint cyan glow that fades out to nothing (no edge, no slab)
  for (let a = -19; a <= 19; a += 0.5) for (let b = -9; b <= 9; b += 0.5) {
    const d = (a / 19) ** 2 + (b / 9) ** 2; if (d >= 1) continue;
    const [x, y] = at(a, b, 0), k = (1 - d) ** 2;
    if (k * 34 < 3) continue;
    (lit ? c.glow : c.set).call(c, x, y, NEON.cyan, Math.round(k * (lit ? 34 : 26)));
  }
  // wake: short broken ripples off the bow and along both sides, pale on the water
  for (const [a, b] of [[17, 0], [18, -1.5], [18, 1.5], [19.5, -3], [19.5, 3], [6, -7.5], [3, -8], [6, 7.5], [3, 8], [-10, -7], [-13, -7.5], [-10, 7], [-13, 7.5]]) {
    const [x, y] = at(a, b, 0);
    (lit ? c.glow : c.set).call(c, x, y, [190, 240, 255], lit ? 120 : 110);
    (lit ? c.glow : c.set).call(c, x + 1, y, [190, 240, 255], lit ? 60 : 55);
  }
  for (const [a, b, col] of [[-12, -3, NEON.cyan], [-12, 3, NEON.magenta], [-5, -3, NEON.cyan], [-5, 3, NEON.magenta]]) {
    for (let z = 0; z < HOVER; z++) { const [x, y] = at(a, b, z); (lit ? c.glow : c.set).call(c, x, y, col, 40 + z * 13); (lit ? c.glow : c.set).call(c, x + 1, y, col, 20 + z * 7); }
    for (let dx = -2; dx <= 2; dx++) { const [x, y] = at(a, b, 0); (lit ? c.glow : c.set).call(c, x + dx, y, col, 70 - Math.abs(dx) * 20); }
  }
  // hull
  prism(c, {
    head, a0: -16, a1: 16, hw, z0: HOVER, z1: HOVER + THICK, top: R[3], l: R[2], r: R[1],
    deco: (f, a, b, z) => {
      if (f === 'top') {
        for (const [sa, sb] of SLOTS) if (Math.abs(a - sa) <= 2.6 && Math.abs(b - sb) <= 2.1) return (Math.abs(Math.abs(a - sa) - 2.6) < 0.6 || Math.abs(Math.abs(b - sb) - 2.1) < 0.6) ? R[0] : R[1];
        return Math.abs(b) > hw(a) - 1.1 ? R[4] : null;
      }
      if (z === HOVER) return dk(R[0], 0.35);   // the waterline band
      if (z === HOVER + 1) return R[0];
      if (z === HOVER + 2) return neon;
      return null;
    },
  });
  // cabin, pods and mast, back to front
  const parts = [];
  const cab = { a: -11.5, b: 0, d: 0 };
  parts.push({ k: 'cabin', pt: rot(cab.a, 0) });
  for (let i = 0; i < crates; i++) parts.push({ k: 'pod', i, pt: rot(SLOTS[i][0], SLOTS[i][1]) });
  parts.sort((q, r) => (q.pt[0] + q.pt[1]) - (r.pt[0] + r.pt[1]));
  const WL = WINDOW_LIT[1], z0 = HOVER + THICK;
  for (const q of parts) {
    if (q.k === 'cabin') {
      prism(c, {
        head, a0: -14.5, a1: -8.5, hw: 3.6, z0, z1: z0 + 7, top: BODY.steel[3], l: BODY.steel[2], r: BODY.steel[1],
        deco: (f, a, b, z) => {
          if (f === 'top') return Math.abs(a + 11.5) < 1.5 && Math.abs(b) < 2 ? BODY.steel[2] : null;
          if (z === z0 + 3 || z === z0 + 4) { const m = Math.floor((a + 20) / 2.5 + (b + 10) / 2.5) & 1; return lit ? { col: m ? WL[2] : WL[1], glow: true } : (m ? BODY.teal[4] : BODY.teal[3]); }
          if (z === z0) return BODY.steel[0];
          return null;
        },
      });
      const [mx, my] = at(-11.5, 0, z0 + 7);
      c.set(mx, my - 1, BODY.steel[3]); c.set(mx, my - 2, BODY.steel[2]); c.set(mx, my - 3, BODY.steel[3]);
    } else {
      const [sa, sb] = SLOTS[q.i], R2 = PODS[q.i], lc = LIGHTS[Math.floor(hash01(q.i, 5) * 3)];
      prism(c, {
        head, a0: -2.6, a1: 2.6, hw: 2.1, off: rot(sa, sb), z0, z1: z0 + 5, top: R2[3], l: R2[2], r: R2[1],
        deco: (f, a, b, z) => {
          if (f === 'top') return Math.abs(a) < 1 && Math.abs(b) < 0.7 ? { col: lc, glow: lit } : null;
          if (z === z0 + 2) return f === 'l' ? lt(acc, 0.1) : acc;
          return null;
        },
      });
    }
  }
  // status light on the mast
  if (flag) {
    const [x, y] = at(-11.5, 0, z0 + 11);
    for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) (lit ? c.glow : c.set).call(c, x + dx, y + dy, lt(flag, 0.15));
    if (lit) for (const [dx, dy] of [[-2, 0], [1, 0], [0, 1], [-1, 1], [-2, -1], [1, -1], [0, -2], [-1, -2]]) c.glow(x + dx, y + dy, flag, 70);
  }
  // bow lamp
  { const [x, y] = at(15, 0, HOVER + 3); (lit ? c.glow : c.set).call(c, x, y, [242, 240, 255]); }
  if (hl) {
    const H = hex('#f2f0ff'), out = [];
    for (let y = c.y0; y < c.y0 + c.h; y++) for (let x = c.x0; x < c.x0 + c.w; x++) {
      if (c.get(x, y)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => solid(c, x + ax, y + ay))) out.push([x, y]);
    }
    for (const [x, y] of out) c.set(x, y, H);
  } else c.outline();
  c.flush(g, fx, fy, eg);
}
// a fully opaque base pixel (the soft shadow and the thruster wash are translucent and get no outline)
function solid(c, x, y) { const i = ((y - c.y0) * c.w + (x - c.x0)) * 4; return x >= c.x0 && y >= c.y0 && x < c.x0 + c.w && y < c.y0 + c.h && c.rgba()[i + 3] === 255; }
