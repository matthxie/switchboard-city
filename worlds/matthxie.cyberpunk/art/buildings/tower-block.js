// Boxy brutalist megablock: stacked concrete slabs with balconies and AC units, a tall vertical neon glyph strip on the SW face.
import { canvasOf, hash01, iso, BODY, NEON, dims, bodyH, accentOf, extentOf, box, winFn, faceSW, neon, halo, rimNeon, windowPoints, dk } from './kit.js';

export const name = 'tower-block';
export const frames = 1;
export const emissive = true;

export function extent(p, style) { const d = dims(p); return extentOf(d, bodyH(d) + 22); }

const SH = 24;
function slabs(d) {
  const { w, h } = d, H = bodyH(d), n = Math.max(2, Math.round(H / SH)), out = [];
  for (let i = 0; i < n; i++) {
    const a = [0, 0.25, 0.5][Math.floor(hash01(d.v, i, 1) * 3)], b = [0, 0.2, 0.4][Math.floor(hash01(d.v, i, 2) * 3)];
    const ya = [0.06, 0.3, 0.55][Math.floor(hash01(d.v, i, 3) * 3)];
    out.push({ x0: 0.06 + (i === 0 ? 0 : a), x1: w - 0.06 - (i === 0 ? 0 : b), y0: ya, y1: h - 0.15, z0: i * SH, z1: i === n - 1 ? H : (i + 1) * SH });
  }
  return out;
}
const sign = d => ({ tx0: Math.min(d.w - 0.5, 1.05), tx1: Math.min(d.w - 0.5, 1.05) + 0.4 });

function build(c, d, lit, style) {
  const acc = accentOf(d, style), con = BODY.concrete, H = bodyH(d), s = slabs(d);
  const dkCon = d.v % 2 ? BODY.slate : con;
  s.forEach((b, i) => {
    const pal = i % 3 === 1 ? dkCon : con, len = (b.x1 - b.x0) * 16, lenE = (b.y1 - b.y0) * 16, base = { seed: d.v * 5 + i, lit, cw: 6, ch: 8, ww: 3, wh: 4, ox: 3, oy: 5, litFrac: 0.45, ac: 0.12, steel: BODY.steel, glassR: BODY.glass, topPad: 4 };
    const slabH = b.z1 - b.z0;
    box(c, b, {
      rp: pal,
      W: (u, v, x, y, h) => {
        if (v < 2) { c.set(x, y, v === 1 ? pal[3] : pal[0]); return; }   // balcony slab edge and its shadow
        if (v === 2 || (v === 3 && u % 6 < 3)) { c.set(x, y, pal[0]); return; }
        winFn(c, { ...base, wall: pal[2], edge: pal[3], len, face: 0, h })(u, v - 2, x, y);
        if (v === slabH - 1) c.set(x, y, pal[3]);
        else if (v > 4 && v < 8 && u > 1 && u < len - 1 && u % 6 === 0) c.set(x, y, pal[0]);   // balcony rail post
      },
      E: (u, v, x, y, h) => {
        if (v < 2) { c.set(x, y, v === 1 ? pal[2] : pal[0]); return; }
        winFn(c, { ...base, wall: pal[1], edge: pal[1], len: lenE, face: 1, h })(u, v - 2, x, y);
        if (v === slabH - 1) c.set(x, y, pal[2]);
      },
    });
  });
  // neon glyph strip on the SW face
  const sg = sign(d), z0 = 12, z1 = Math.max(60, H - 30), top = s[0];
  faceSW(sg.tx0 - 0.1, sg.tx1 + 0.1, top.y1 + 0.0, z0 - 2, z1 + 2, (u, v, x, y) => { c.set(x, y, dk(BODY.slate[0], 0.2)); });
  faceSW(sg.tx0, sg.tx1, top.y1 + 0.0, z0, z1, (u, v, x, y) => {
    const gi = Math.floor(v / 9), lv = v % 9, h = hash01(d.v, gi, 11), pat = Math.floor(h * 4);
    if (lv === 8) return;
    const on = pat === 0 ? (u < 3 || lv < 2 || lv > 5 && u > 2) : pat === 1 ? (u === 2 || lv === 3 || lv === 7) : pat === 2 ? (lv < 2 || lv === 4 || (u < 2 && lv < 8)) : (lv > 5 || (u > 3) || lv === 2);
    if (on) neon(c, lit, x, y, hash01(d.v, gi, 12) > 0.8 ? NEON.white : acc);
  });
  halo(c, lit, sg.tx0 * 16 - top.y1 * 16, 0, acc, 0);
  // rooftop: water tank and a small neon rim
  const t = s[s.length - 1];
  rimNeon(c, lit, t, acc, 1);
  const bx = { x0: t.x0 + 0.3, y0: t.y0 + 0.2, x1: t.x0 + 0.3 + 0.7, y1: t.y0 + 0.2 + 0.7, z0: t.z1, z1: t.z1 + 9 };
  box(c, bx, { rp: BODY.steel });
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, bodyH(d) + 22));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), H = bodyH(d), b = slabs(d)[0];
  return { door: iso(d.w / 2, d.h - 0.15, 5), ridge: iso(d.w / 2, d.h / 2, H), windows: windowPoints({ x0: 0.1, x1: d.w - 0.1, y0: 0.3, y1: d.h - 0.15 }, [H * 0.2, H * 0.3, H * 0.45, H * 0.55, H * 0.7, H * 0.8]) };
}
