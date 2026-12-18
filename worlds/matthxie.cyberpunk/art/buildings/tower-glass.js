// Glass curtain-wall skyscraper: cyan/blue window grid in mullion bands, setback crown, rooftop antenna with a beacon.
import { canvasOf, ramp, hex, dk, lt, iso, BODY, NEON, dims, bodyH, accentOf, extentOf, inset, box, winFn, faceSW, faceSE, neon, halo, rimNeon, windowPoints } from './kit.js';

export const name = 'tower-glass';
export const frames = 1;
export const emissive = true;

const ANT = 56;
export function extent(p, style) { const d = dims(p); return extentOf(d, bodyH(d) + ANT + 8); }

function sections(d) {
  const { w, h } = d, H = bodyH(d), pz = 10;
  const mk = (f, z0, z1) => ({ x0: inset(w, f), y0: inset(h, f), x1: w - inset(w, f), y1: h - inset(h, f), z0, z1 });
  const out = [mk(0, 0, pz), mk(0.1, pz, Math.round(H * 0.7)), mk(0.45, Math.round(H * 0.7), Math.round(H * 0.9)), mk(0.8, Math.round(H * 0.9), H)];
  return out;
}

function build(c, d, lit, style) {
  const acc = accentOf(d, style), H = bodyH(d), secs = sections(d);
  const baseG = d.v % 2 ? '#1f5f8c' : '#1b4a86', glassR = ramp(baseG), glassE = ramp(dk(hex(baseG), 0.32)), con = BODY.concrete;
  secs.forEach((b, k) => {
    const len = (b.x1 - b.x0) * 16, lenE = (b.y1 - b.y0) * 16;
    if (k === 0) {
      // plinth with a glowing lobby band
      box(c, b, {
        rp: con,
        W: (u, v, x, y) => { if (v >= 2 && v < 7 && u > 2 && u < len - 2 && (u % 8) !== 0) neon(c, lit, x, y, lit ? [255, 200, 110] : hex('#5f6e8f')); else c.set(x, y, v === 9 ? con[3] : u === 0 ? con[3] : con[2]); },
        E: (u, v, x, y) => { if (v >= 2 && v < 7 && u > 2 && u < lenE - 2 && (u % 8) !== 0) neon(c, lit, x, y, lit ? [255, 200, 110] : hex('#4b5878')); else c.set(x, y, con[1]); },
      });
      return;
    }
    const bw = (face, L) => (u, v, x, y, h) => winFn(c, {
      wall: (face ? glassE : glassR)[0], edge: (face ? glassE : glassR)[1], len: L, lit, seed: d.v * 7 + k, face, cw: 4, ch: 6, ww: 3, wh: 5, ox: 1, oy: 1, litFrac: 0.4, tones: [0.15, 0.7, 0.15], glassR: face ? glassE : glassR, h, topPad: 1,
    })(u, v, x, y);
    box(c, b, { rp: glassR, W: bw(0, len), E: (u, v, x, y, h) => bw(1, lenE)(u, v, x, y, h), top: lit ? dk(glassR[2], 0.2) : glassR[3] });
    // vertical band shading: a dark mullion column every 16 px on the west face
    if (k === 1) faceSW(b.x0, b.x1, b.y1, b.z0, b.z1, (u, v, x, y) => { if (u % 16 === 0) c.set(x, y, glassR[0]); });
    rimNeon(c, lit, b, k === 3 ? acc : NEON.cyan, 1);
  });
  // crown details, antenna, beacon
  const top = secs[3], [cx, cy] = iso((top.x0 + top.x1) / 2, (top.y0 + top.y1) / 2, H);
  box(c, { x0: (top.x0 + top.x1) / 2 - 0.35, y0: (top.y0 + top.y1) / 2 - 0.35, x1: (top.x0 + top.x1) / 2 + 0.35, y1: (top.y0 + top.y1) / 2 + 0.35, z0: H, z1: H + 7 }, { rp: BODY.steel });
  const steel = BODY.steel;
  for (let k = 0; k < ANT; k++) c.set(Math.round(cx), cy - 7 - k, k % 9 === 4 ? steel[4] : k < 30 ? steel[3] : steel[2]);
  for (let k = 0; k < 3; k++) { c.set(cx - 1, cy - 7 - 12 - k * 8, steel[3]); c.set(cx + 1, cy - 7 - 12 - k * 8, steel[3]); c.set(cx - 2 + 0, cy - 7 - 12 - k * 8 - 0, steel[3]); c.set(cx + 2, cy - 7 - 12 - k * 8, steel[3]); }
  const by = cy - 7 - ANT;
  halo(c, lit, cx, by, [255, 60, 70], 60);
  if (lit) c.glow(cx, by, [255, 70, 80]); else c.set(cx, by, hex('#a02a3a'));
  if (lit) c.glow(cx, by - 1, [255, 190, 190]);
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, bodyH(d) + ANT + 8));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}

export function anchors(p, style) {
  const d = dims(p), H = bodyH(d), s = sections(d), b = s[1];
  return { door: iso(d.w / 2, d.h, 5), ridge: iso(d.w / 2, d.h / 2, H + ANT), windows: windowPoints(b, [H * 0.15, H * 0.25, H * 0.35, H * 0.45, H * 0.55, H * 0.62]) };
}
