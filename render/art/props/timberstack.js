// Engine prop art: timberstack (a yard's timber). p: { w, h tiles (default 3x2), v 0..1 }: v0 squared baulks in layers on
// stickers with planks leaning on the front; v1 round logs in their bark between stakes. Foot = the footprint's north corner.
import { Surf, ramp, V, dimsOf, footExtent, line, h2 } from './_yard-kit.js';

export const name = 'timberstack';
export const frames = 1;
const SAWN = ['#c29056', '#b07e4a', '#cda066'].map(ramp), END = ramp('#e0bd82'), STICK = ramp('#6a4830');
const BARK = ['#76533a', '#65503f', '#855c3a'].map(ramp);
export function extent(p) { const [w, h] = dimsOf(p, 3, 2); return footExtent(w, h, 0, 24, [3, 3, 3, 3]); }

function baulks(s, X, Y) {
  const n = Math.max(2, Math.floor((Y - 8) / 7));
  for (let layer = 0; layer < 3; layer++) {
    const z = 2 + layer * 7, count = n - (layer === 2 ? 1 : 0);
    for (const x of [7, X / 2, X - 10]) s.box(x, 2, x + 3, 2 + n * 7, z - 2, z, STICK);
    for (let i = 0; i < count; i++) {
      const k = h2(layer, i, 7), y = 2 + i * 7, xa = 2 + k % 4, xb = X - 3 - (k >> 3) % 5, R = SAWN[k % 3];
      s.box(xa, y, xb, y + 6, z, z + 5, R);
      // pale sawn end with a heart mark
      s.wpoly([[xb, y + 6, z + 5], [xb, y, z + 5], [xb, y, z], [xb, y + 6, z]], END[1]);
      s.wpoly([[xb, y + 5, z + 4], [xb, y + 1, z + 4], [xb, y + 1, z + 1], [xb, y + 5, z + 1]], END[2]);
      { const [vx, vy] = V(xb, y + 3, z + 2); s.set(vx, vy, STICK[2]); }
      line(s, [xa, y + 6, z + 5], [xb, y + 6, z + 5], R[4]);
      line(s, [xa, y + 6, z], [xb, y + 6, z], R[0]);
    }
  }
  // planks leaning against the front
  const yf = 2 + n * 7;
  for (const [x, i] of [[6, 0], [11, 1], [17, 2]]) {
    if (x + 6 > X) break;
    const R = SAWN[(i + 2) % 3], zt = 15 + (i & 1) * 3;
    s.wpoly([[x, yf + 5, 0], [x + 4, yf + 5, 0], [x + 4 - i, yf, zt], [x - i, yf, zt]], R[3]);
    line(s, [x + 4, yf + 5, 0], [x + 4 - i, yf, zt], R[1]);
  }
}

function logs(s, X, Y) {
  const r = 4.6, n = Math.max(2, Math.floor((Y - 4) / 9));
  const log = (y, z, xa, xb, R) => {
    // the barrel: lengthwise lines around the half of the section that faces the viewer
    for (let i = 0; i <= 60; i++) {
      const a = -0.8 + i / 60 * 3.5, dy = r * Math.cos(a), dz = r * Math.sin(a);
      const c = a > 1.9 ? R[2] : a > 1.0 ? R[3] : a > 0.3 ? R[2] : a > -0.2 ? R[1] : R[0];
      for (let x = xa; x <= xb; x++) { const [vx, vy] = V(x, y + dy, z + dz); s.set(vx, vy, h2(x >> 2, i >> 3, y | 0) % 5 === 0 ? R[1] : c); }
    }
    const ring = q => Array.from({ length: 14 }, (_, i) => [xb, y + q * Math.cos(i * Math.PI / 7), z + q * Math.sin(i * Math.PI / 7)]);
    s.wpoly(ring(r + 0.3), R[0]); s.wpoly(ring(r - 0.8), END[2]); s.wpoly(ring(r * 0.5), END[1]); s.wpoly(ring(r * 0.2), END[3]);
  };
  const rows = [n, n - 1, n - 2].filter(c => c > 0);
  const stake = y => s.box(X - 12, y, X - 9, y + 3, 0, 13, STICK);
  stake(1);
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const k = h2(row, i, 11);
      log(3 + r + i * 9 + row * 4.5, r + row * 7.4, 3 + k % 5, X - 3 - (k >> 4) % 6, BARK[k % 3]);
    }
  });
  stake(4 + n * 9);
}

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 3, 2), s = new Surf(extent(p));
  (Math.abs(p && p.v | 0) % 2 ? logs : baulks)(s, w * 16, h * 16);
  s.outline();
  s.blit(g, fx, fy);
}
