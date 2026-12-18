// Mid-rise apartment block: 6-12 storeys with rows of balconies, an optional setback, shopfronts with awnings and neon
// signs at street level (more and brighter downtown), rooftop clutter.
import { canvasOf, ramp, hash01, iso, clamp, BODY, NEON_LIST, dims, spanH, core01, accentOf, extentOf, box, winFn, neon, glyphStrip, roofClutter, windowPoints, inset } from './kit.js';

export const name = 'midrise';
export const frames = 1;
export const emissive = true;

const GF = 18, FH = 11, UP = 36;
const WALLS = [BODY.concrete, ramp('#6f7088'), ramp('#74685f')];
const AWN = [[200, 64, 80], [60, 150, 170], [226, 190, 80], [226, 226, 236]];
const storeys = p => clamp(Math.round((spanH(p, 80, 150, 2) - GF) / FH), 6, 12);
function parts(p, d) {
  const n = storeys(p), sb = n >= 8 && hash01(d.v, 70) > 0.5 ? Math.floor(n * (0.55 + 0.2 * hash01(d.v, 71))) : n, ix = inset(d.w, 0.5) + 0.05, iy = inset(d.h, 0.5) + 0.05;
  const lo = { x0: 0.1, y0: 0.1, x1: d.w - 0.1, y1: d.h - 0.1, z0: 0, z1: GF + FH * sb };
  const up = sb < n ? { x0: lo.x0 + ix, y0: lo.y0 + iy, x1: lo.x1 - ix * 0.6, y1: lo.y1 - iy * 0.6, z0: lo.z1, z1: GF + FH * n } : null;
  return { n, lo, up, top: up || lo };
}
export function extent(p, style) { const d = dims(p); return extentOf(d, parts(p, d).top.z1 + UP); }

function face(c, lit, d, p, pal, fc, len, ground) {
  const sh = fc ? 1 : 2, seed = d.v * 11 + fc, cr = core01(p), pSign = 1 - 0.6 * cr, alpha = Math.round(255 - 110 * cr);
  return (u, v, x, y, h) => {
    if (ground && v < GF) {
      c.set(x, y, v < 2 ? pal[0] : pal[sh]);
      const k = Math.floor(u / 14), lu = u - k * 14, r = hash01(seed, k, 80);
      if (lu < 2 || lu > 11 || u >= len - 2) return;
      if (v >= 2 && v < 12) { if (lit) c.glow(x, y, r < 0.4 ? [255, 214, 130] : r < 0.7 ? [140, 220, 255] : [255, 150, 230], fc ? 190 : 235); else c.set(x, y, BODY.glass[v > 8 ? 3 : 2]); }
      else if (v >= 12 && v < 15) { const a = AWN[Math.floor(r * 4)]; c.set(x, y, a.map(q => q * (fc ? 0.6 : 1) * (v === 14 ? 0.8 : 1))); }
      else if (v >= 15) { c.set(x, y, pal[0]); if (hash01(seed, k, 81) < pSign && v < 17 && hash01(seed, u >> 1, v, 82) > 0.3 && lu > 2 && lu < 11) neon(c, lit, x, y, NEON_LIST[Math.floor(hash01(seed, k, 83) * 6)], alpha); }
      return;
    }
    const lv = ground ? v - GF : v, f = lv % FH, bal = (u % 16) > 1 && (u % 16) < 14 && (fc ? hash01(seed, u >> 4, lv / FH | 0) > 0.4 : true);
    const wallC = u % 16 === 0 ? pal[sh - 1] : pal[sh];
    winFn(c, { wall: wallC, edge: pal[sh + 1] ?? pal[4], len, lit, seed, face: fc, cw: 8, ch: FH, ww: 4, wh: 5, ox: 2, oy: 4, litFrac: 0.45, ac: 0, h, topPad: 1 })(u, lv, x, y);
    if (v >= h - 2) c.set(x, y, v === h - 1 ? pal[4] : pal[0]);
    else if (bal && f === 0) c.set(x, y, pal[fc ? 3 : 4]);
    else if (bal && f === 1) c.set(x, y, BODY.slate[0]);
    else if (bal && f === 3) c.set(x, y, fc ? [104, 112, 136] : [176, 184, 206]);
    else if (bal && f === 2 && u % 3 === 0) c.set(x, y, fc ? [84, 90, 112] : [130, 138, 160]);
  };
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), { n, lo, up, top } = parts(p, d), c = canvasOf(...extentOf(d, top.z1 + UP)), pal = WALLS[d.v % 3], acc = accentOf(d, style);
  const flat = b => (x, y, tx, ty) => (tx > b.x1 - 0.12 || ty > b.y1 - 0.12 ? BODY.concrete[4] : BODY.concrete[3]);
  const mk = (b, ground) => box(c, b, { rp: pal, top: flat(b), W: face(c, lit, d, p, pal, 0, (b.x1 - b.x0) * 16, ground), E: face(c, lit, d, p, pal, 1, (b.y1 - b.y0) * 16, ground) });
  mk(lo, true);
  if (up) mk(up, false);
  if (core01(p) < 0.4 && lo.x1 - lo.x0 > 2) glyphStrip(c, lit, lo.x0 + (lo.x1 - lo.x0) * 0.6, lo.x0 + (lo.x1 - lo.x0) * 0.6 + 0.3, lo.y1, GF + 8, GF + 8 + 24 + (d.v % 3) * 8, d.v, acc);
  const roof = { ...top, z1: top.z1 }, kinds = [['hvac', 'tank'], ['hvac', 'antenna'], ['tank', 'antenna'], ['hvac', 'fan']][d.v % 4];
  roofClutter(c, lit, { ...roof, x1: (roof.x0 + roof.x1) / 2 + 0.2 }, kinds[0], d.v, acc);
  roofClutter(c, lit, { ...roof, x0: (roof.x0 + roof.x1) / 2 - 0.2 }, kinds[1], d.v + 1, acc);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), { lo, top, n } = parts(p, d);
  return { door: iso(d.w / 2, d.h - 0.1, 5), ridge: iso(d.w / 2, d.h / 2, top.z1), windows: windowPoints(lo, [GF + 6, GF + 2 * FH + 6, GF + 4 * FH + 6, GF + 5 * FH + 6, GF + 7 * FH + 6].map(z => Math.min(z, lo.z1 - 4))) };
}
