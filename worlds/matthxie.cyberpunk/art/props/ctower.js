// Harbour control tower, 2x2 tiles: a slim concrete shaft, a wide glazed control cab (lit at night), a radar dish on a mast, a red
// aircraft-warning beacon and a static, pale searchlight cone fanning south over the water (emissive layer only, night only).
// Pivot: the footprint's NORTH corner (like pad.js).
import { canvasOf, lt } from '../px.js';
import { BODY, WINDOW_LIT } from '../palette.js';
import { box, solid, shadow, view, bar, boxExt, neonCell } from './_kit.js';

export const name = 'ctower';
export const frames = 1;
export const emissive = true;
const SH = 88, CAB0 = SH, CAB1 = SH + 15, ROOF = CAB1 + 2, TOP = ROOF + 14;
const CONE = { ax: 2, ay: 16 - (CAB0 + 6), ex: 22, ey: 52, hw: 34, ry: 12 };
export function extent(p, style) { const b = boxExt(0, 0, 32, 32, -1, TOP + 6, 4); return [Math.min(b[0], -26), b[1], Math.max(b[2], 62), Math.max(b[3], CONE.ey + CONE.ry + 3)]; }
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const R = BODY.concrete, S = BODY.steel, WL = WINDOW_LIT[1], c = canvasOf(...extent(p, style));
  shadow(c, 0, 16, 18, 8, 60);
  box(c, 16, 16, 7, 7, 0, 5, solid(R));
  box(c, 16, 16, 4.5, 4.5, 5, SH, { ...solid(R), deco: (f, a, b, z) => (f === 'top' ? null : z % 12 === 0 ? R[0] : Math.abs(b) < 0.5 && f === 'l' && z % 12 > 3 && z % 12 < 9 ? neonCell(lit, WL[0]) : f === 'r' && Math.abs(a) < 0.6 ? R[0] : null) });
  box(c, 16, 16, 7, 7, SH - 3, SH, solid(R));                                              // cab corbel
  box(c, 16, 16, 12, 12, CAB0, CAB1, {                                                     // glazed cab
    top: R[3], l: S[2], r: S[1], deco: (f, a, b, z) => {
      if (f === 'top') return null;
      const u = f === 'l' ? a : b;
      if (z === CAB0 || z === CAB1 - 1 || Math.abs(Math.abs(u) - 11.5) < 0.6 || Math.floor(u + 24) % 6 === 0) return S[3];   // frame and mullions
      return lit ? { col: z > CAB0 + 5 ? WL[1] : WL[2], glow: true } : (z > CAB0 + 5 ? BODY.teal[3] : BODY.teal[4]);
    },
  });
  box(c, 16, 16, 13, 13, CAB1, ROOF, { ...solid(R), deco: (f, a, b, z) => (f === 'top' ? null : z === CAB1 ? R[0] : null) });
  bar(c, [16, 16, ROOF], [16, 16, TOP - 5], 1, [S[3]]);                                       // mast and radar dish
  const [mx, my] = view(16, 16, TOP - 4);
  for (let y = -3; y <= 3; y++) for (let x = -6; x <= 6; x++) { const d = (x * x) / 36 + (y * y) / 9; if (d <= 1) c.set(mx + x, my + y, d > 0.7 ? S[4] : x < 0 ? S[3] : S[2]); }
  for (let x = -5; x <= 5; x++) c.set(mx + x, my + 4 - (Math.abs(x) > 3 ? 1 : 0), S[1]);
  bar(c, [16, 16, TOP - 4], [20, 20, TOP - 1], 1, [S[4]]);
  c.outline();
  const [bx, by] = view(16, 16, TOP + 1), red = [255, 42, 58];
  (lit ? c.glow : c.set).call(c, bx, by, red); (lit ? c.glow : c.set).call(c, bx, by - 1, red);
  if (lit) { c.glow(bx - 1, by, red, 90); c.glow(bx + 1, by, red, 90); c.glow(bx, by - 2, red, 70); }
  c.flush(g, fx, fy, eg);
  if (lit && eg) {                                                                         // searchlight cone: emissive only, static
    const k = canvasOf(...extent(p, style)), { ax, ay, ex, ey, hw, ry } = CONE;
    for (let y = ay; y <= ey + ry; y++) {
      const tt = Math.min(1, (y - ay) / (ey - ay)), cx = ax + (ex - ax) * tt, w = y <= ey ? 1 + (hw - 1) * tt : hw * Math.sqrt(1 - ((y - ey) / ry) ** 2);
      for (let x = Math.ceil(cx - w); x <= cx + w; x++) k.set(x, y, [214, 238, 255], Math.round(34 - 18 * tt + (y > ey ? 6 : 0) + (Math.abs(x - cx) > w - 1.2 ? 6 : 0)));
    }
    k.flush(eg, fx, fy, null);
  }
}
