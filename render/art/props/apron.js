// Engine prop art: apron (a paved deck built out over the water: a wharf or reclaimed yard). p: { w, h tiles, v: 0 granite
// setts on a coursed stone face with iron bollards, 1 dressed pale flagstones with inlaid brass and rune-blue guide lines on an
// ashlar face with timber fenders }. Foot = the footprint's north corner; the top sits TOP px above the water. anchors.edge: the south edge middle.
import { Surf, ramp, h2, dimsOf, footExtent, rgbOf, V } from './_yard-kit.js';

export const name = 'apron';
export const frames = 1;
const TOP = 6, LOW = -6;
const SETT = ramp('#a09a8c'), FLAG = ramp('#bdb29c'), FACE = [ramp('#8c8274'), ramp('#a1968a')];
const BRASS = ramp('#c49a48'), RUNE = rgbOf('#6fc3df'), RUNE_D = rgbOf('#5b8fb0'), FEND = ramp('#6e4a30'), IRON = ramp('#3a3a42');
const vOf = p => (p && p.v | 0) & 1;
export function extent(p) { const [w, h] = dimsOf(p, 2, 2); return footExtent(w, h, LOW, TOP + 6); }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 2), v = vOf(p), X = w * 16, Y = h * 16, F = FACE[v];
  const s = new Surf(extent(p));
  // the faces: courses every 4 px (rough stone) or 6 px (ashlar), darker and wet below the waterline
  const zOn = (f, x, y) => (f === 'l' ? (x + 2 * Y) / 2 - y : (2 * X - x) / 2 - y);
  const along = (f, x) => (f === 'l' ? x + Y : X - x);
  s.box(0, 0, X, Y, LOW, TOP, F, (f, x, y, base) => {
    if (f === 't') return null;
    const z = zOn(f, x, y), a = along(f, x), shade = f === 'r';
    let c = shade ? F[1] : F[2];
    if (z < -1) c = shade ? F[0] : F[1];
    if (v === 0) { if (Math.round(z) % 4 === 0 || ((a + (Math.floor(z / 4) & 1) * 6) | 0) % 12 === 0) c = shade ? F[0] : F[1]; }
    else {
      if (((Math.round(z) % 6) + 6) % 6 === 0 || ((a + (Math.floor(z / 6) & 1) * 8) | 0) % 16 === 0) c = shade ? F[0] : F[1];
      const q = (a | 0) % 16;
      if (f === 'l' && q >= 6 && q < 10 && z > -5 && z < 5) c = Math.abs(z - 2) < 0.6 ? IRON[2] : FEND[q === 6 ? 3 : q === 9 ? 0 : 2];
    }
    return c;
  });
  // the top: setts (4 px cobbles, each its own shade) or staggered flagstones with a kerb and inlaid lines
  const R = v ? FLAG : SETT, [ex0, ey0, ex1, ey1] = extent(p);
  for (let y = ey0; y < ey1; y++) for (let x = ex0; x < ex1; x++) {
    const m = y + TOP, wx = m + x / 2, wy = m - x / 2;
    if (wx < 0 || wx > X || wy < 0 || wy > Y) continue;
    let c;
    if (v === 0) {
      const i = Math.floor(wx / 4), j = Math.floor(wy / 4), hh = h2(i, j, 7);
      c = (wx % 4 < 0.6 || wy % 4 < 0.6) ? R[1] : R[(hh & 3) === 0 ? 3 : (hh & 3) === 1 ? 1 : 2];
      if (wy > Y - 3 || wx > X - 3) c = R[3];
    } else {
      const row = Math.floor(wy / 10), ox = wx + (h2(row, 1, 3) % 14), hh = h2(Math.floor(ox / 14), row, 3) & 7;
      c = (wy % 10 < 0.7 || ox % 14 < 0.7) ? R[1] : hh === 0 ? R[3] : hh === 1 ? FACE[1][3] : R[2];
      // the inlaid guide lines: brass along the edges, a dashed rune-blue one down the middle of the deck
      if ((Math.abs(wy - (Y - 8)) < 0.7 && wx > 5 && wx < X - 5) || (Math.abs(wx - 6) < 0.7 && wy > 5 && wy < Y - 8)) c = BRASS[(x & 7) === 0 ? 4 : 2];
      if (h > 1 && Math.abs(wy - Math.floor(Y / 2)) < 0.7 && wx > 8 && wx < X - 6 && (wx % 10) < 5) c = (wx % 10) < 1.5 ? RUNE_D : RUNE;
      // stone kerb on the water edges
      if (wy > Y - 3 || wx > X - 3) c = ((wy > Y - 3 ? wx : wy) % 8) < 0.8 ? R[1] : R[4];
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
