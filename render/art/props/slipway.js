// Engine prop art: slipway (timber launching ways sloping down toward +y, a cradle, and a big wooden hull on the stocks:
// keel along y, planked toward the stern, bare frames toward the bow at +y; scaffold, ladder, loose timbers).
// p: { w, h tiles (default 5x7) }. Foot = the footprint's north corner. anchors.bow: the stem post's head.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, line } from './_yard-kit.js';

export const name = 'slipway';
export const frames = 1;
const WAY = ramp('#76563a'), OAK = ramp('#a9713f'), RIB = ramp('#c7955a'), HOLD = ramp('#5c3b28'), PALE = ramp('#d2a96c');
const BED = ramp('#8d7a5c'), PITCH = ramp('#3d2c2c'), RED = ramp('#9c4434');
export function extent(p) { const [w, h] = dimsOf(p, 5, 7); return footExtent(w, h, 0, 46, [3, 3, 3, 3]); }

function geometry(w, h) {
  const X = w * 16, Y = h * 16, cx = X / 2, ya = Y * 0.1, yb = Y * 0.88, B = Math.min(X * 0.19, 18);
  const ground = y => 8 - 7 * y / Y;
  const keel = y => ground(y) + 4;
  const half = t => B * (t < 0.25 ? 0.68 + t * 1.28 : t < 0.55 ? 1 : Math.max(0.12, Math.cos((t - 0.55) / 0.45 * 1.42)));
  const depth = t => 23 + 5 * (t - 0.45) * (t - 0.45) * 4;
  // a point on the hull: t along the keel (0 stern .. 1 bow), side -1/+1, k 0 (keel) .. 1 (sheer)
  const at = (t, side, k) => {
    const y = ya + (yb - ya) * t, a = k * Math.PI / 2;
    return [cx + side * half(t) * Math.sin(a), y, keel(y) + depth(t) * (1 - Math.cos(a))];
  };
  return { X, Y, cx, ya, yb, ground, keel, half, depth, at };
}

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 5, 7), G = geometry(w, h), { X, Y, cx, ya, yb, ground, keel, at } = G, s = new Surf(extent(p));
  const beam = (xa, xb, R, z = 0, th = 2) => {
    s.wpoly([[xa, 2, ground(2) + z], [xb, 2, ground(2) + z], [xb, Y - 1, ground(Y - 1) + z], [xa, Y - 1, ground(Y - 1) + z]], R[3]);
    s.wpoly([[xb, 2, ground(2) + z], [xb, Y - 1, ground(Y - 1) + z], [xb, Y - 1, ground(Y - 1) + z - th], [xb, 2, ground(2) + z - th]], R[1]);
    s.wpoly([[xa, Y - 1, ground(Y - 1) + z], [xb, Y - 1, ground(Y - 1) + z], [xb, Y - 1, ground(Y - 1) + z - th], [xa, Y - 1, ground(Y - 1) + z - th]], R[2]);
  };
  // the bed: sleepers across the slope, then the two launching ways on them
  for (let y = 5; y < Y - 3; y += 10) s.box(8, y, X - 8, y + 4, Math.max(0, ground(y) - 3), ground(y) - 1, BED);
  for (const x of [cx - 17, cx + 13]) beam(x, x + 4, WAY, 1, 3);
  // keel blocks
  for (let y = ya + 6; y < yb; y += 13) s.box(cx - 3, y - 2, cx + 3, y + 2, ground(y), keel(y) - 1, WAY);
  const quad = (t0, t1, side, k0, k1, c) => s.wpoly([at(t0, side, k0), at(t1, side, k0), at(t1, side, k1), at(t0, side, k1)], c);
  const curve = (t, side, c, thick = true) => {
    for (let i = 0; i < 12; i++) {
      const a = at(t, side, i / 12), b = at(t, side, (i + 1) / 12);
      line(s, a, b, c[2]);
      if (thick) line(s, [a[0], a[1] - 1, a[2]], [b[0], b[1] - 1, b[2]], c[1]);
    }
  };
  const N = 28, K = 6, end = k => 0.8 - k * 0.036;   // the lower strakes run further toward the bow
  s.box(cx - 2, ya - 3, cx + 1, ya, keel(ya), keel(ya) + 29, OAK);   // the stern post
  // the far side, seen from inside: planked aft, frames forward
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) if ((i + 0.5) / N < end(k) - 0.04)
    quad(i / N, (i + 1) / N, -1, k / K, (k + 1) / K, HOLD[k & 1 ? 2 : 1]);
  for (let t = 0.04; t < 0.99; t += 0.075) curve(t, -1, t < 0.5 ? WAY : RIB, t > 0.5);
  for (let i = 0; i < N; i++) line(s, at(i / N, -1, 1), at((i + 1) / N, -1, 1), PALE[2]);
  // keel and the frames' floors
  line(s, at(0, 1, 0), at(1, 1, 0), PITCH[2]);
  for (let t = 0.5; t < 0.97; t += 0.075) { line(s, at(t, -1, 0.33), at(t, 1, 0.33), RIB[1]); }
  // the near side: frames first, planking over them
  for (let t = 0.04; t < 0.99; t += 0.075) curve(t, 1, RIB);
  for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = Math.min((i + 1) / N, end(k));
    if (t0 >= end(k)) continue;
    const R = k < 2 ? PITCH : k === 4 ? RED : OAK, tone = k === 3 || k === 5 ? 3 : 2;
    quad(t0, t1, 1, k / K, (k + 1) / K, k < 2 ? R[2 + (k & 1)] : R[tone]);
    line(s, at(t0, 1, k / K), at(t1, 1, k / K), R[0]);
  }
  // deck beams across the planked quarter, and the little aft deck
  for (let t = 0.3; t < 0.58; t += 0.13) { const a = at(t, -1, 0.93), b = at(t, 1, 0.93); line(s, a, b, WAY[3]); line(s, [a[0], a[1], a[2] - 1], [b[0], b[1], b[2] - 1], WAY[1]); }
  for (let i = 0; i < 6; i++) { const t0 = i * 0.035, t1 = t0 + 0.035; s.wpoly([at(t0, -1, 0.95), at(t1, -1, 0.95), at(t1, 1, 0.95), at(t0, 1, 0.95)], PALE[i & 1 ? 1 : 2]); }
  // the sheer rail and the stem and stern posts
  for (let i = 0; i < N; i++) {
    const a = at(i / N, 1, 1), b = at((i + 1) / N, 1, 1);
    line(s, a, b, PALE[3]); line(s, [a[0], a[1], a[2] - 1], [b[0], b[1], b[2] - 1], PALE[1]);
  }
  const stem = [[cx, yb - 2, keel(yb)], [cx, yb + 5, keel(yb) + 8], [cx, yb + 7, keel(yb) + 18], [cx, yb + 6, keel(yb) + 28]];
  for (let i = 0; i < 3; i++) for (const d of [-1, 0, 1]) {
    const a = stem[i], b = stem[i + 1];
    line(s, [a[0] + d, a[1], a[2]], [b[0] + d, b[1], b[2]], d < 0 ? PALE[3] : d ? OAK[1] : RIB[2]);
  }
  // the cradle: slanting struts from the ways up to the bilge
  for (let t = 0.12; t < 0.9; t += 0.19) {
    const top = at(t, 1, 0.45), foot = [cx + 27, top[1], ground(top[1])];
    line(s, foot, top, WAY[2]); line(s, [foot[0], foot[1] - 1, foot[2]], [top[0], top[1] - 1, top[2]], WAY[0]);
  }
  // scaffold along the planked quarter: poles, a walkway, its rail
  const sx = X - 9, plank = 15;
  const poles = [ya + 3, ya + 19, ya + 35];
  for (const y of poles) { line(s, [sx + 3, y, 0], [sx + 3, y, plank + 8], WAY[3]); line(s, [sx + 4, y, 0], [sx + 4, y, plank + 8], WAY[1]); }
  s.box(sx, ya, sx + 4, ya + 38, plank - 2, plank - 1, WAY);
  line(s, [sx + 3, poles[0], plank + 8], [sx + 3, poles[2], plank + 8], PALE[2]);
  line(s, [sx + 4, poles[0], 1], [sx + 4, poles[1], plank], WAY[2]);
  // a ladder up to the walkway
  const lad = ya + 42;
  for (const d of [0, 4]) line(s, [sx + 5, lad + 8 + d, 0], [sx, lad - 4 + d, plank + 4], PALE[2]);
  for (let i = 1; i < 7; i++) { const k = i / 7, z = (plank + 4) * k, x = sx + 5 - 5 * k, y = lad + 8 - 12 * k; line(s, [x, y, z], [x, y + 4, z], PALE[3]); }
  // loose timbers beside the bow
  for (const [dx, y, len, z] of [[0, 0, 24, 0], [5, 3, 22, 0], [2, 2, 20, 3]])
    s.box(X - 12 + dx, Y - 34 + y, X - 8 + dx, Y - 34 + y + len, z, z + 3, PALE, (f, x, yy, base) => (f === 'l' ? RIB[3] : base));
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w, h] = dimsOf(p, 5, 7), G = geometry(w, h); return { bow: V(G.cx, G.yb + 6, G.keel(G.yb) + 28).map(Math.round) }; };
