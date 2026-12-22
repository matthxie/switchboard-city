// Engine prop art: apron (a paved deck built out over the water: a wharf or reclaimed yard). p: { w, h tiles, v: 0 granite
// setts on a coursed stone face with iron bollards, 1 concrete slabs with painted lines on a concrete face with rubber
// fenders }. Foot = the footprint's north corner; the top sits TOP px above the water. anchors.edge: the south edge middle.
import { Surf, ramp, h2, dimsOf, footExtent, rgbOf, V } from './_yard-kit.js';

export const name = 'apron';
export const frames = 1;
const TOP = 6, LOW = -6;
const SETT = ramp('#a09a8c'), CONC = ramp('#b9b5aa'), FACE = [ramp('#8c8274'), ramp('#a19e96')];
const YEL = rgbOf('#d9b347'), WHITE = rgbOf('#e9e5db'), FEND = rgbOf('#2a2830'), IRON = ramp('#3a3a42');
const vOf = p => (p && p.v | 0) & 1;
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, LOW, TOP + 6); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), v = vOf(p), X = w * 16, Y = h * 16, F = FACE[v];
  const s = new Surf(extent(p));
  // the faces: courses every 4 px (stone) or a pour line (concrete), darker and wet below the waterline
  const zOn = (f, x, y) => (f === 'l' ? (x + 2 * Y) / 2 - y : (2 * X - x) / 2 - y);
  const along = (f, x) => (f === 'l' ? x + Y : X - x);
  s.box(0, 0, X, Y, LOW, TOP, F, (f, x, y, base) => {
    if (f === 't') return null;
    const z = zOn(f, x, y), a = along(f, x), shade = f === 'r';
    let c = shade ? F[1] : F[2];
    if (z < -1) c = shade ? F[0] : F[1];
    if (v === 0) { if (Math.round(z) % 4 === 0 || ((a + (Math.floor(z / 4) & 1) * 6) | 0) % 12 === 0) c = shade ? F[0] : F[1]; }
    else if (Math.round(z) === 2) c = shade ? F[0] : F[1];
    if (v === 1 && f === 'l' && (a | 0) % 16 >= 7 && (a | 0) % 16 < 9 && z > -3 && z < 3) c = FEND;
    return c;
  });
  // the top: setts (4 px cobbles, each its own shade) or concrete slabs (32 px) with joints, a kerb and painted lines
  const R = v ? CONC : SETT, [ex0, ey0, ex1, ey1] = extent(p);
  for (let y = ey0; y < ey1; y++) for (let x = ex0; x < ex1; x++) {
    const m = y + TOP, wx = m + x / 2, wy = m - x / 2;
    if (wx < 0 || wx > X || wy < 0 || wy > Y) continue;
    let c;
    if (v === 0) {
      const i = Math.floor(wx / 4), j = Math.floor(wy / 4), hh = h2(i, j, 7);
      c = (wx % 4 < 0.6 || wy % 4 < 0.6) ? R[1] : R[(hh & 3) === 0 ? 3 : (hh & 3) === 1 ? 1 : 2];
      if (wy > Y - 3 || wx > X - 3) c = R[3];
    } else {
      const hh = h2(Math.floor(wx / 32), Math.floor(wy / 32), 3);
      c = (wx % 32 < 0.6 || wy % 32 < 0.6) ? R[1] : (hh & 7) === 0 ? R[1] : R[2];
      if (wy > Y - 9 && wy < Y - 7.5 && (wx % 8) < 5) c = YEL;            // the line along the edge
      if (wx > 5 && wx < 6.5 && wy > 4 && wy < Y - 10) c = YEL;
      if ((wy % 32) > 15.4 && (wy % 32) < 16.6 && (wx % 12) < 6 && wy < Y - 12) c = WHITE;   // lane lines
      if (wy > Y - 2 || wx > X - 2) c = R[3];
    }
    s.set(x, y, c);
  }
  // iron bollards along the south edge of the stone wharf
  if (v === 0) for (let wx = 12; wx < X - 4; wx += 24) {
    const [bx, by] = V(wx, Y - 3, TOP);
    s.rect(bx - 1, by - 3, 3, 3, IRON[1]); s.set(bx - 1, by - 3, IRON[3]); s.rect(bx - 2, by - 4, 5, 1, IRON[2]);
  }
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [w, h] = dimsOf(p, 2, 2); return { edge: V(w * 8, h * 16, TOP).map(Math.round) }; };
