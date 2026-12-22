// Engine prop art: cask (a great wine or ale cask lying on a timber cradle, or an upright brewing vat with a ladder).
// p: { w, h tiles (default 2x2), v 0..1 lying casks, 2..3 upright vats }. Foot = the footprint's north corner.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, line } from './_yard-kit.js';

export const name = 'cask';
export const frames = 1;
const WOOD = [ramp('#96603a'), ramp('#7a3f30'), ramp('#a5763f'), ramp('#6f5440')];
const HOOPS = [ramp('#4a4654'), ramp('#b58a3a'), ramp('#4a4654'), ramp('#8a5a3a')];
const CRADLE = ramp('#5c3e2a'), BRASS = ramp('#d0a845'), FROTH = [rgbOf('#f1e3b8'), rgbOf('#d8bf82'), rgbOf('#a8702f')];
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, 0, 36, [2, 2, 2, 2]); }

const tone = l => (l > 0.82 ? 4 : l > 0.5 ? 3 : l > 0.1 ? 2 : l > -0.35 ? 1 : 0);

function lying(s, X, Y, v) {
  const R = WOOD[v], H = HOOPS[v], cx = X / 2, r0 = Math.min(11, X / 2 - 5), cz = r0 + 6, y0 = 4, y1 = Y - 5;
  const rad = y => r0 + 2 * Math.sin(Math.PI * (y - y0) / (y1 - y0));
  const pt = (a, y, r = rad(y)) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
  const saddle = y => {
    s.box(cx - r0 - 1, y - 2, cx + r0 + 1, y + 2, 0, 4, CRADLE);
    for (const x of [cx - r0 - 1, cx + r0 - 3]) s.box(x, y - 2, x + 4, y + 2, 4, 11, CRADLE);
  };
  saddle(y0 + 4);
  // the belly: staves running along y, iron hoops across
  const N = 18, hoop = y => [y0 + 1, y0 + 6, y1 - 7, y1 - 2].some(q => y >= q && y < q + 1.8);
  for (let i = 0; i < N; i++) {
    const a = -0.9 + i * (Math.PI + 1.8) / N, b = a + (Math.PI + 1.8) / N, m = (a + b) / 2;
    const t = tone(-0.45 * Math.cos(m) + 0.8 * Math.sin(m));
    for (let y = y0; y < y1; y += 1) {
      const c = hoop(y) ? H[Math.min(4, t + 1)] : R[i & 1 ? t : Math.max(0, t - 1)];
      s.wpoly([pt(a, y), pt(b, y), pt(b, y + 1.01), pt(a, y + 1.01)], c);
    }
  }
  // the head facing the viewer: rim, boards, a brass tap
  const disc = (r, c) => s.wpoly(Array.from({ length: 28 }, (_, i) => pt(i * Math.PI / 14, y1, r)), c);
  disc(r0 + 0.4, H[2]); disc(r0 - 1.2, R[4]);
  disc(r0 - 2.6, (x) => ((x & 3) === 0 ? R[1] : R[2]));
  const [hx, hy] = V(cx, y1, cz);
  s.ell(hx, hy - 2, 2.5, 2.5, R[0]); s.set(hx - 1, hy - 3, R[3]);
  const [tx, ty] = V(cx, y1 + 1, cz - r0 + 4);
  s.rect(tx - 1, ty, 3, 2, BRASS[2]); s.set(tx - 1, ty, BRASS[4]); s.rect(tx - 2, ty - 2, 5, 1, BRASS[3]); s.set(tx, ty - 1, BRASS[2]); s.set(tx, ty + 2, BRASS[1]);
  saddle(y1 - 3.5);
}

function vat(s, X, Y, v) {
  const R = WOOD[v], H = HOOPS[v], cx = X / 2 + 1, cy = Y / 2 - 1, r = Math.min(X, Y) / 2 - 4, ht = 26;
  const [vx, vy] = V(cx, cy), rx = r * Math.SQRT2, ry = rx / 2;
  for (let x = Math.floor(vx - rx - 1); x <= Math.ceil(vx + rx + 1); x++) for (let z = 0; z <= ht; z++) {
    const w = rx * (1.07 - 0.07 * z / ht), u = (x + 0.5 - vx) / w;
    if (Math.abs(u) > 1) continue;
    let t = u < -0.6 ? 3 : u < 0.05 ? 2 : u < 0.6 ? 1 : 0;
    const hoop = z === 3 || z === 4 || z === 13 || z === 14 || z === ht - 3;
    const stave = Math.floor(Math.asin(u) * 7 + 20), seam = Math.floor(Math.asin((x + 1.5 - vx) / w > 1 ? 1 : (x + 1.5 - vx) / w) * 7 + 20) !== stave;
    s.set(x, Math.round(vy - z + ry * Math.sqrt(1 - u * u)), hoop ? H[Math.min(4, t + (z === 4 || z === 14 ? 2 : 0))] : R[seam ? Math.max(0, t - 1) : t]);
  }
  s.ell(vx, vy - ht, rx, ry, R[4]);
  if (v === 2) {   // open: a froth of new ale
    s.ell(vx, vy - ht, rx - 2.5, ry - 1.5, (x, y, u, w) => (w < -0.45 ? R[0] : ((x * 3 + y * 5) % 7) === 0 ? FROTH[2] : ((x + y) % 5) === 0 ? FROTH[1] : FROTH[0]));
    line(s, [cx - 2, cy - 2, ht], [cx + 6, cy - 6, ht + 8], CRADLE[3]);
  } else {         // lidded: a flat boarded lid with cross battens, a raised hatch and a brass knob
    s.ell(vx, vy - ht - 2, rx - 0.5, ry, (x, y, u, w) => (u * u + w * w > 0.72 ? R[u + w < 0 ? 4 : 1] : ((x - y * 2) % 7 + 7) % 7 === 0 ? R[2] : R[3]));
    for (const d of [-4, 4]) line(s, [cx - 6 + d, cy + 6 + d, ht + 2], [cx + 6 + d, cy - 6 + d, ht + 2], R[1]);
    s.ell(vx, vy - ht - 3, 4, 2.2, R[1]); s.ell(vx, vy - ht - 4, 4, 2, R[4]);
    s.rect(vx - 1, vy - ht - 7, 3, 2, BRASS[2]); s.set(vx - 1, vy - ht - 7, BRASS[4]);
    const [tx, ty] = V(cx + r * 0.72, cy + r * 0.72, 8); s.rect(tx, ty, 3, 2, BRASS[2]); s.set(tx + 2, ty + 2, BRASS[3]);
  }
  // a ladder leaning on the lit side
  const lx = cx - r * 0.55, ly = cy + r * 0.85;
  const foot = d => [lx + d - 1, ly + 5, 0], head = d => [lx + d + 1, ly, ht + 3];
  for (let k = 0.1; k < 0.95; k += 0.14) {
    const mix = d => foot(d).map((q, i) => q + (head(d)[i] - q) * k);
    line(s, mix(0), mix(6), CRADLE[3]);
  }
  for (const d of [0, 6]) { line(s, foot(d), head(d), CRADLE[4]); line(s, [foot(d)[0] + 1, foot(d)[1], 0], [head(d)[0] + 1, head(d)[1], ht + 3], CRADLE[1]); }
}

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), v = Math.abs(p && p.v | 0) % 4, X = w * 16, Y = h * 16, s = new Surf(extent(p));
  (v < 2 ? lying : vat)(s, X, Y, v);
  s.outline();
  s.blit(g, fx, fy);
}
