// Megatower headquarters, the crown of the city: a main tower with a spire and a slimmer second tower in the same footprint,
// a glowing sky-bridge between them, a huge vertical logo, a beacon at the spire tip, a podium with a plaza canopy.
import { canvasOf, ramp, hash01, iso, BODY, NEON, dims, spanH, accentOf, extentOf, box, neon, halo, rimNeon, glyphStrip, curtainWall, podiumFaces, topFace, faceSW, faceSE, roofClutter, windowPoints } from './kit.js';

export const name = 'hq';
export const frames = 1;
export const emissive = true;

const GP = 34, SPIRE = 58, CANOPY = 24;
const PALS = [ramp('#33589a'), ramp('#2a6a86'), ramp('#4a4a9a')];
function parts(p, d) {
  const H = spanH(p, 300, 420, 4), pd = Math.min(0.9, 0.3 * d.h), W = d.w - 0.4, ix = 0.12 * W;
  const pod = { x0: 0.08, y0: 0.08, x1: d.w - 0.08, y1: d.h - 0.5 * pd - 0.05, z0: 0, z1: GP };
  const ay1 = d.h - pd, A = { x0: 0.2 + W * 0.52, y0: 0.2, x1: 0.2 + W * 0.98, y1: ay1, z0: GP, z1: Math.round(H * 0.72) };
  const A2 = { x0: A.x0 + ix * 0.5, y0: A.y0 + 0.1, x1: A.x1 - ix * 0.5, y1: A.y1 - 0.1, z0: A.z1, z1: H };
  const B = { x0: 0.2, y0: 0.3, x1: 0.2 + W * 0.27, y1: ay1, z0: GP, z1: Math.round(H * 0.86) };
  const bz = Math.round(H * 0.6), br = { x0: B.x1, x1: A.x0, y0: Math.max(A.y0, B.y0) + 0.1, y1: Math.min(A.y1, B.y1) - 0.1, z0: bz, z1: bz + 13 };
  const can = { x0: 0.2, x1: d.w - 0.2, y0: pod.y1 - 0.05, y1: d.h - 0.08, z0: CANOPY, z1: CANOPY + 3 };
  return { H, pod, A, A2, B, br, can };
}
export function extent(p, style) { const d = dims(p); return extentOf(d, parts(p, d).H + SPIRE + 8); }

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), { H, pod, A, A2, B, br, can } = parts(p, d), c = canvasOf(...extentOf(d, H + SPIRE + 8)), acc = accentOf(d, style), pal = PALS[d.v % 3], con = BODY.concrete;
  topFace(pod.x0, pod.y1, pod.x1, d.h - 0.04, 0, (x, y, rw, re, tx, ty) => c.set(x, y, (Math.floor(tx * 2) + Math.floor(ty * 2)) % 2 ? con[2] : con[3]));   // plaza paving
  box(c, pod, { rp: con, top: () => con[3], ...podiumFaces(c, lit, d.v, GP, pod) });
  rimNeon(c, lit, pod, acc, 1);
  const tower = (b, k, top) => {
    box(c, b, { rp: pal, top: (x, y, tx, ty) => (tx > b.x1 - 0.1 || ty > b.y1 - 0.1 ? BODY.steel[4] : BODY.steel[3]), W: curtainWall(c, lit, pal, 0, d.v + k * 5, (b.x1 - b.x0) * 16), E: curtainWall(c, lit, pal, 1, d.v + k * 5, (b.y1 - b.y0) * 16) });
    rimNeon(c, lit, b, top, 1);
  };
  tower(B, 1, NEON.white);
  // sky-bridge, glowing
  box(c, br, {
    rp: BODY.steel, top: () => BODY.steel[3],
    W: (u, v, x, y, h) => { if (v === 0 || v === h - 1) c.set(x, y, BODY.steel[4]); else neon(c, lit, x, y, v < 3 ? [180, 120, 60] : [255, 200, 120]); if (u % 8 === 0 && v > 0) c.set(x, y, BODY.steel[1]); },
    E: (u, v, x, y, h) => { if (v === 0 || v === h - 1) c.set(x, y, BODY.steel[3]); else neon(c, lit, x, y, [200, 140, 80], 210); },
  });
  tower(A, 0, NEON.cyan);
  tower(A2, 2, acc);
  // huge vertical logo on the main tower
  const lx = A.x0 + (A.x1 - A.x0) * 0.5 - 0.2;
  glyphStrip(c, lit, lx, lx + 0.4, A.y1, GP + 18, A.z1 - 14, d.v, acc);
  rimNeon(c, lit, A2, NEON.white, 8);
  // mast on the second tower, spire on the main tower
  roofClutter(c, lit, B, 'antenna', d.v, acc);
  const [sx, sy] = iso((A2.x0 + A2.x1) / 2, (A2.y0 + A2.y1) / 2, H);
  for (let k = 0; k < SPIRE; k++) { const w = k < 12 ? 2 : k < 30 ? 1 : 0; for (let i = -w; i <= w; i++) c.set(sx + i, sy - k, i < 0 || (w === 0 && k % 6 < 3) ? BODY.steel[4] : BODY.steel[2]); }
  halo(c, lit, sx, sy - SPIRE, [255, 60, 70], 80); neon(c, lit, sx, sy - SPIRE, [255, 80, 90]); neon(c, lit, sx, sy - SPIRE - 1, [255, 150, 150]);
  neon(c, lit, sx, sy - 26, NEON.white);
  // plaza canopy on slim posts
  box(c, can, { rp: BODY.steel, top: () => BODY.steel[3], W: (u, v, x, y, h) => c.set(x, y, v === h - 1 ? BODY.steel[4] : BODY.steel[2]), E: (u, v, x, y) => c.set(x, y, BODY.steel[1]) });
  rimNeon(c, lit, can, acc, 1);
  for (let k = 0; k < 4; k++) { const [x, y] = iso(can.x0 + 0.1 + (can.x1 - can.x0 - 0.2) * k / 3, can.y1 - 0.06, 0); for (let z = 0; z < CANOPY; z++) c.set(x, y - 1 - z, BODY.steel[z % 4 ? 3 : 2]); }
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), { H, A, pod } = parts(p, d);
  return { door: iso(d.w / 2, pod.y1, 6), ridge: iso(d.w / 2, d.h / 2, H + SPIRE), windows: windowPoints(A, [GP + 20, GP + 70, GP + 130, GP + 190, H * 0.6, H * 0.7].map(z => Math.min(z, A.z1 - 6))) };
}
