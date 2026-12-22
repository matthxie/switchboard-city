// Engine prop art: oxcart (a heavy two-axle wagon with high plank sides, barrels and sacks under a canvas tilt, drawn
// by one ox; an actor's sprite, one per heading). p: { v heading 0..3 (engine facing: 0 +x, 1 +y, 2 -x, 3 -y) }.
// Foot = the vehicle's centre on the ground. Also exports the small depth-buffered solid painter the golem and galleon use.
import { Surf, ramp, rgbOf, h2 } from './_yard-kit.js';

export { ramp, rgbOf, h2 };

const F = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * A depth-buffered painter in heading-local coordinates: a along the heading, b across it, z up. The view looks along
 * world (1,1,1), so depth = x + y + z and every heading sorts itself. Tones follow the surface normal (top lightest,
 * +y faces lit, +x faces in shade). A colour is an rgb triple, a ramp (toned by the normal) or fn(u, w) giving either.
 */
export class Solid {
  constructor(ext, v) {
    this.s = new Surf(ext);
    this.fine = [];   // hair-thin lines, drawn after the outline so they stay one pixel
    this.z = new Float32Array(this.s.w * this.s.h).fill(-1e9);
    [this.fx, this.fy] = F[v & 3];
    this.k = 1;       // a uniform scale on every local point (a big model drawn smaller to fit its berth)
  }
  W(a, b, z) { return [a * this.fx - b * this.fy, a * this.fy + b * this.fx, z]; }
  /** Is a local direction turned toward the viewer? */
  faces(na, nb, nz = 0) { const [x, y] = this.W(na, nb, 0); return x + y + nz > 0; }
  tone(n) {
    const l = Math.hypot(...n) || 1;
    let [x, y, z] = [n[0] / l, n[1] / l, n[2] / l];
    if (x + y + z < 0) { x = -x; y = -y; z = -z; }
    return Math.max(0, Math.min(4, Math.round(x * x * (x > 0 ? 1 : 2.2) + y * y * (y > 0 ? 2 : 1) + z * z * (z > 0 ? 3 : 0))));
  }
  put(x, y, z, c, bias = 0) {
    x *= this.k; y *= this.k; z *= this.k;
    const s = this.s, px = Math.round(x - y) - s.x0, py = Math.round((x + y) / 2 - z) - s.y0;
    if (px < 0 || py < 0 || px >= s.w || py >= s.h) return;
    const d = x + y + z + bias, i = py * s.w + px;
    if (d < this.z[i]) return;
    this.z[i] = d;
    s.set(px + s.x0, py + s.y0, c);
  }
  /** A surface given by f(u, w) -> [a, b, z] over the unit square, sampled densely. */
  surf(f, col, bias = 0, nu = 0, nw = 0) {
    const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const len = g => { let n = 0; for (let i = 0; i < 6; i++) n += d(g(i / 6), g((i + 1) / 6)); return n; };
    nu = nu || Math.ceil(3 * Math.max(len(t => f(t, 0)), len(t => f(t, 0.5)), len(t => f(t, 1)))) + 1;
    nw = nw || Math.ceil(3 * Math.max(len(t => f(0, t)), len(t => f(0.5, t)), len(t => f(1, t)))) + 1;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nw; j++) {
      const u = i / nu, w = j / nw, p = this.W(...f(u, w));
      let c = typeof col === 'function' ? col(u, w) : col;
      if (!c) continue;
      if (c.length === 5) {
        const e = 0.01, pu = this.W(...f(u < 0.5 ? u + e : u - e, w)), pw = this.W(...f(u, w < 0.5 ? w + e : w - e));
        const su = u < 0.5 ? 1 : -1, sw = w < 0.5 ? 1 : -1;
        const A = [0, 1, 2].map(k => (pu[k] - p[k]) * su), B = [0, 1, 2].map(k => (pw[k] - p[k]) * sw);
        c = c[this.tone([A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]])];
      }
      this.put(p[0], p[1], p[2], c, bias);
    }
  }
  quad(p0, p1, p2, p3, col, bias) {
    this.surf((u, w) => [0, 1, 2].map(k => (p0[k] * (1 - u) + p1[k] * u) * (1 - w) + (p3[k] * (1 - u) + p2[k] * u) * w), col, bias);
  }
  /** A box; tex(face, u, w) may replace the ramp's colour (face 't' top, 'a' an end, 'b' a side; w = 0 at the bottom). */
  box(a0, b0, a1, b1, z0, z1, R, tex) {
    const c = (face, n) => {
      const t = this.tone(this.W(...n));
      return tex ? (u, w) => tex(face, u, w, t) || R[t] : R[t];
    };
    const a = this.faces(1, 0) ? a1 : a0, b = this.faces(0, 1) ? b1 : b0;
    this.quad([a, b0, z0], [a, b1, z0], [a, b1, z1], [a, b0, z1], c('a', [a === a1 ? 1 : -1, 0, 0]));
    this.quad([a0, b, z0], [a1, b, z0], [a1, b, z1], [a0, b, z1], c('b', [0, b === b1 ? 1 : -1, 0]));
    this.quad([a0, b0, z1], [a1, b0, z1], [a1, b1, z1], [a0, b1, z1], c('t', [0, 0, 1]));
  }
  /** An ellipsoid with radii along, across and up; tex(a, b, z, tone) may override. */
  ball(ca, cb, cz, ra, rb, rz, R, tex, bias = 0) {
    const n = Math.ceil(Math.max(ra, rb, rz) * 14);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n / 2; j++) {
      const th = i / n * Math.PI * 2, ph = j / (n / 2) * Math.PI - Math.PI / 2;
      const ux = Math.cos(ph) * Math.cos(th), uy = Math.cos(ph) * Math.sin(th), uz = Math.sin(ph);
      const a = ca + ra * ux, b = cb + rb * uy, z = cz + rz * uz, p = this.W(a, b, z);
      const t = this.tone(this.W(ux / ra, uy / rb, uz / rz));
      this.put(p[0], p[1], p[2], (tex && tex(a, b, z, t)) || R[t], bias);
    }
  }
  /** A line w pixels thick (w 1 or 2). */
  line(p, q, c, w = 1, bias = 0) {
    const P = this.W(...p), Q = this.W(...q), n = Math.ceil(3 * Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2])) + 1;
    for (let i = 0; i <= n; i++) {
      const [x, y, z] = [0, 1, 2].map(k => P[k] + (Q[k] - P[k]) * i / n);
      this.put(x, y, z, c, bias);
      if (w > 1) this.put(x + 0.5, y - 0.5, z, c, bias);
    }
  }
  /** A one-pixel line that takes no outline (rigging, reins). */
  thin(p, q, c) { this.fine.push([p, q, c]); }
  /** A single detail pixel at a local point. */
  dot(a, b, z, c, bias = 0.8) { const p = this.W(a, b, z); this.put(p[0], p[1], p[2], c, bias); }
  /** Darken the far side of depth steps, outline, and blit with the foot at (x, y). */
  finish(g, x, y) {
    const { w, h, d } = this.s, z = this.z, edge = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (z[k] < -1e8) continue;
      if ((i && z[k - 1] - z[k] > 7) || (i < w - 1 && z[k + 1] - z[k] > 7) || (j && z[k - w] - z[k] > 7) || (j < h - 1 && z[k + w] - z[k] > 7)) edge.push(k * 4);
    }
    for (const k of edge) { d[k] *= 0.68; d[k + 1] *= 0.65; d[k + 2] *= 0.75; }
    this.s.outline();
    for (const [p, q, c] of this.fine) this.line(p, q, c, 1, -0.5);
    this.s.blit(g, x, y);
  }
}

export const name = 'oxcart';
export const frames = 1;
export function extent() { return [-26, -30, 26, 18]; }

const WOOD = ramp('#9a6638'), DARK = ramp('#53352a'), IRON = ramp('#474452'), CANVAS = ramp('#d8cba4'), SACK = ramp('#c2a66c');
const BARREL = ramp('#a9713c'), OX = ramp('#b9824f'), HORN = rgbOf('#f3e9c8'), MUZZLE = ramp('#dcc29c'), INK = rgbOf('#1d1233'), RED = ramp('#a5443a');

export function draw(g, p, fx, fy) {
  const v = Math.abs(p && p.v | 0) & 3, s = new Solid(extent(), v);
  const wheel = (a, b, r) => {
    const out = Math.sign(b);
    const disc = (bb, r0, r1, c, bias) => s.surf((u, w) => {
      const th = u * Math.PI * 2, q = r0 + (r1 - r0) * w;
      return [a + q * Math.cos(th), bb, r + q * Math.sin(th)];
    }, c, bias);
    disc(b, r - 1.2, r, DARK[1], 0.3);
    disc(b, 0, r - 1.2, WOOD[0], 0);
    for (let k = 0; k < 4; k++) { const th = k * Math.PI / 4 + 0.4, c = Math.cos(th) * (r - 1), n = Math.sin(th) * (r - 1); s.line([a - c, b, r - n], [a + c, b, r + n], WOOD[3], 1, 0.5); }
    s.dot(a, b + out * 0.5, r, IRON[4], 1.2);
  };
  for (const side of [-6, 6]) { wheel(-9.5, side, 4.3); wheel(-1, side, 3.5); }
  // bed with high plank sides
  s.box(-13, -5, 2, 5, 4, 11, WOOD, (face, u, w, t) => {
    if (face === 't') return DARK[2];
    if (w > 0.86) return WOOD[4];
    if ((u < 0.06 || u > 0.94) || (face === 'b' && Math.abs(u - 0.5) < 0.04)) return IRON[t];
    return Math.floor(w * 7) % 3 === 0 ? WOOD[Math.max(0, t - 1)] : null;
  });
  // load at the front: two barrels and a sack
  const barrel = (a, b) => {
    s.surf((u, w) => { const th = u * Math.PI * 2, r = 2.3 + 0.6 * Math.sin(w * Math.PI); return [a + r * Math.cos(th), b + r * Math.sin(th), 9 + w * 7]; },
      (u, w) => (Math.abs(w - 0.55) < 0.07 || w > 0.9 ? IRON[2] : BARREL[u > 0.1 && u < 0.4 ? 3 : (u * 12 | 0) % 2 ? 2 : 1]));
    s.surf((u, w) => [a + 2.3 * w * Math.cos(u * 6.283), b + 2.3 * w * Math.sin(u * 6.283), 16], (u, w) => (w > 0.75 ? DARK[2] : BARREL[4]), 0.2);
  };
  barrel(-1, -2.3); barrel(-0.5, 2.3);
  s.ball(-4, 0.5, 13, 2.4, 3.4, 3, SACK);
  // canvas tilt over the rear of the bed
  const arch = (u, th) => [-13.5 + u * 8.5, 5.6 * Math.cos(th), 11 + 8.5 * Math.sin(th)];
  s.surf((u, w) => arch(u, w * Math.PI), (u) => (Math.abs(u - 0.5) < 0.06 || u < 0.05 || u > 0.95 ? SACK : CANVAS));
  for (const u of [0, 1]) s.surf((t, q) => { const c = arch(u, t * Math.PI); return [c[0], c[1] * q, 11 + (c[2] - 11) * q]; }, (t, q) => (q > 0.8 ? CANVAS[3] : q < 0.45 && u === 1 ? DARK[0] : CANVAS[1]));
  // shaft and ox
  s.line([2, 0, 6], [8, 0, 7], DARK[2], 2);
  for (const a of [5, 10.5]) for (const b of [-2, 2]) {
    s.box(a - 0.9, b - 0.9, a + 0.9, b + 0.9, 1, 6, OX);
    s.box(a - 0.9, b - 0.9, a + 1, b + 0.9, 0, 1.2, DARK);
  }
  const hide = (a, b, z, t) => (z < 6.2 ? MUZZLE[t] : null);
  s.ball(7.5, 0, 8.2, 5, 3.6, 3.7, OX, hide);
  s.ball(9.8, 0, 9.6, 2.8, 3.2, 3.2, OX);
  s.box(9, -3.4, 10.4, 3.4, 9.5, 13.2, RED);                    // collar yoke
  s.ball(13.2, 0, 10, 2.8, 2.3, 2.6, OX);
  s.ball(15, 0, 9, 1.5, 1.7, 1.4, MUZZLE);
  for (const k of [-1, 1]) {
    s.dot(14.6, k * 1.9, 11, INK, 1.5);
    s.line([13, k * 1.8, 12], [13.2, k * 3.6, 12.6], HORN, 1, 0.5);
    s.line([13.2, k * 3.6, 12.6], [14, k * 3.8, 14.6], HORN, 1, 0.5);
  }
  s.thin([2, 3.8, 11], [12, 2.6, 10.5], DARK[1]);                // rein
  s.thin([2.5, -3.8, 11], [12, -2.6, 10.5], DARK[1]);
  s.finish(g, fx, fy);
}
