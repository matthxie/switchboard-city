// Stacked capsule housing: a steel frame holding rows of modular pods, each with a round porthole, and an outside stair.
import { canvasOf, ramp, hash01, iso, clamp, BODY, WINDOW_LIT, dims, spanH, accentOf, extentOf, box, neon, rimNeon, escapeAt, escapeCol, roofClutter, windowPoints } from './kit.js';

export const name = 'capsule';
export const frames = 1;
export const emissive = true;

const CELL_W = 12, CELL_H = 13, PLINTH = 4, ROOF = 6;
const PODS = ['#b9b2a2', '#7f9bb0', '#b86c52', '#cfd2d8', '#8a7aa6'].map(ramp);
const rows = p => clamp(Math.round((spanH(p, 30, 70) - PLINTH) / CELL_H), 2, 5);
const bodyOf = (p, d) => ({ x0: 0.15, y0: 0.15, x1: d.w - 0.15, y1: d.h - 0.15, z0: 0, z1: PLINTH + rows(p) * CELL_H });
export function extent(p, style) { const d = dims(p); return extentOf(d, bodyOf(p, d).z1 + ROOF + 14); }

function podFace(c, lit, face, seed, len, stair) {
  const base = face ? 1 : 2;
  return (u, v, x, y, h) => {
    const steel = BODY.steel, lv = v - PLINTH;
    if (lv < 0) { c.set(x, y, BODY.concrete[face ? 0 : 1]); return; }
    if (v >= h - 1) { c.set(x, y, steel[face ? 2 : 3]); return; }
    const i = Math.floor(u / CELL_W), j = Math.floor(lv / CELL_H), lu = u - i * CELL_W, lw = lv - j * CELL_H;
    const e = escapeAt(u, v, 2, 10, PLINTH, Math.round((h - PLINTH) / CELL_H), CELL_H);
    c.set(x, y, lw === 0 ? steel[face ? 2 : 3] : steel[face ? 0 : 1]);   // frame and cross beam
    if (stair && u > 1 && u < 12) { if (e) c.set(x, y, escapeCol(e)); return; }
    if (u >= len - 1 || hash01(seed, i, j, face + 20) < 0.1) return;
    const k = Math.floor(hash01(seed, i, j, 21) * PODS.length), pr = PODS[k];
    const px = lu - 1, py = lw - 1;
    if (px < 0 || px > 9 || py < 0 || py > 10) return;
    if ((px === 0 || px === 9) && (py === 0 || py === 10)) return;   // rounded corners
    c.set(x, y, py === 10 ? pr[base + 1] : py === 0 ? pr[base - 1] : pr[base]);
    const dx = px - 4.5, dy = py - 5.5, r = Math.hypot(dx, dy);
    if (r <= 2.9) {
      const on = lit && hash01(seed, i, j, 23) < 0.4, t = WINDOW_LIT[Math.floor(hash01(seed, i, j, 24) * 3)];
      if (r > 1.8) c.set(x, y, steel[0]);
      else if (on) c.glow(x, y, dy < 0 ? t[2] : t[1]);
      else c.set(x, y, BODY.glass[lit ? 1 : dy < 0 ? 3 : 2]);
    } else if (py === 1 && px > 2 && px < 7) c.set(x, y, pr[base - 1]);   // vent slot
  };
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), b = bodyOf(p, d), c = canvasOf(...extentOf(d, b.z1 + ROOF + 14)), acc = accentOf(d, style);
  const lenW = (b.x1 - b.x0) * 16, lenE = (b.y1 - b.y0) * 16, stairSide = hash01(d.v, 30) > 0.5;
  box(c, b, { rp: BODY.steel, top: (x, y, tx, ty) => (Math.floor(tx * 4) % 2 === 0 && Math.floor(ty * 4) % 2 === 0 ? BODY.concrete[2] : BODY.concrete[3]), W: podFace(c, lit, 0, d.v, lenW, !stairSide), E: podFace(c, lit, 1, d.v, lenE, stairSide) });
  rimNeon(c, lit, b, acc, 2);
  roofClutter(c, lit, b, hash01(d.v, 31) > 0.5 ? 'tank' : 'hvac', d.v, acc);
  // roof rail
  for (let u = 2; u < lenW - 2; u += 3) { const [x, y] = iso(b.x0 + u / 16, b.y1 - 0.06, b.z1); c.set(x, y - 2, BODY.steel[3]); }
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), b = bodyOf(p, d);
  return { door: iso(d.w / 2, d.h - 0.15, 3), ridge: iso(d.w / 2, d.h / 2, b.z1), windows: windowPoints(b, [10, 22, 34, 46, 56, 62].map(z => Math.min(z, b.z1 - 6))) };
}
