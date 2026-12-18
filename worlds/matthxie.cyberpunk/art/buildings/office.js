// Office tower: glass curtain wall with a mullion grid and lit office floors, one or two setbacks, a podium with a lobby,
// a corporate logo in neon near the top and rooftop clutter by variant (tank, HVAC, antenna mast or helipad).
import { canvasOf, ramp, hash01, iso, BODY, WINDOW_LIT, NEON, dims, spanH, accentOf, extentOf, box, neon, rimNeon, cornerNeon, swAt, textRun, roofClutter, windowPoints, inset, curtainWall, podiumFaces } from './kit.js';

export const name = 'office';
export const frames = 1;
export const emissive = true;

const GP = 26, UP = 46;
const GLASS = [ramp('#3b6f9e'), ramp('#2f7a86'), ramp('#4a5f9a')];
const KINDS = ['tank', 'hvac', 'antenna', 'helipad'];
function parts(p, d) {
  const H = spanH(p, 150, 280, 3), two = hash01(d.v, 90) > 0.5, f = z => GP + Math.round((H - GP) * z);
  const pod = { x0: 0.08, y0: 0.08, x1: d.w - 0.08, y1: d.h - 0.08, z0: 0, z1: GP };
  const cuts = two ? [0, f(0.55), f(0.8), H] : [0, f(0.68), H], secs = [], fr = two ? [0.22, 0.4, 0.58] : [0.25, 0.5];
  for (let k = 0; k + 1 < cuts.length; k++) { const ix = inset(d.w, fr[k]) + 0.02, iy = inset(d.h, fr[k]) + 0.02; secs.push({ x0: ix, y0: iy, x1: d.w - ix, y1: d.h - iy, z0: k ? cuts[k] : GP, z1: cuts[k + 1] }); }
  return { H, pod, secs };
}
export function extent(p, style) { const d = dims(p); return extentOf(d, parts(p, d).H + UP); }

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), { H, pod, secs } = parts(p, d), c = canvasOf(...extentOf(d, H + UP)), acc = accentOf(d, style), pal = GLASS[d.v % 3], con = BODY.concrete;
  box(c, pod, { rp: con, top: () => con[3], ...podiumFaces(c, lit, d.v, GP, pod) });
  secs.forEach((b, k) => {
    box(c, b, { rp: pal, top: (x, y, tx, ty) => (tx > b.x1 - 0.1 || ty > b.y1 - 0.1 ? BODY.steel[4] : BODY.steel[3]), W: curtainWall(c, lit, pal, 0, d.v + k * 5, (b.x1 - b.x0) * 16), E: curtainWall(c, lit, pal, 1, d.v + k * 5, (b.y1 - b.y0) * 16) });
    rimNeon(c, lit, b, k === secs.length - 1 ? acc : NEON.cyan, 1);
  });
  cornerNeon(c, lit, secs[0].x1, secs[0].y1, GP, secs[0].z1, acc);
  // corporate logo near the top: a ring mark and a word
  const T = secs[secs.length - 1], [lx, ly] = swAt(T, 5, T.z1 - 14), ln = Math.min(22, Math.floor((T.x1 - T.x0) * 16) - 10);
  if (ln > 12) {
    for (let i = 0; i < ln + 4; i++) for (let j = 0; j < 9; j++) c.set(lx + i - 2, ly + (i >> 1) + j - 2, BODY.slate[0]);
    textRun(c, lit, lx, ly, ln, d.v + 11, acc, 1, 5);
  }
  roofClutter(c, lit, T, KINDS[Math.floor(hash01(d.v, 95) * 4)], d.v, acc);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), { H, secs } = parts(p, d), s = secs[0];
  return { door: iso(d.w / 2, d.h - 0.08, 6), ridge: iso(d.w / 2, d.h / 2, H), windows: windowPoints(s, [GP + 10, GP + 40, GP + 80, GP + 120, H * 0.7, H * 0.85].map(z => Math.min(z, s.z1 - 6))) };
}
