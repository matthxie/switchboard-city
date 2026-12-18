// Hover-barge berth, alongside the quay (terminal.js QUAY: along). Nothing is drawn on the water: the hull (craft/barge.js)
// floats on its own. p: { dir ('x' or 'y': the bay's axis, along the edge), len (keel tiles, default 2), face (0..3; the bay
// runs along it, seaward is face + 1), row (0 at the edge), n (the berth number 1..99; else p.v) }. Pivot: the north corner
// of a len x 1 tile box centred on the hull, at the water surface (z 0).
// Row 0 (against the quay; the quay edge lies one tile of water landward of the hull row, engine/world/quay.js QUAY_GAP):
// a mooring post (bollard) on the quay at the bow and at the stern with a line to the hull, a strip of guide lights along the
// quay edge, the berth number as a hologram over a projector on the quay, and the quay crane (sts.js) working over the hull
// with the shore power and fuel lines from the hookup (hookup.js, under its waterside legs) to the hull's quay side.
// Row 1+ (at anchor past the edge): a mooring buoy off the bow and the stern, each with its line, and the number high over
// the hull (clear of its mast).
import { canvasOf, lt } from '../px.js';
import { BODY, NEON } from '../palette.js';
import { box, solid, view, boxExt } from './_kit.js';
import { drawCrane, craneExt, frameOf } from './sts.js';

export const name = 'bay';
export const frames = 1;
export const emissive = true;
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001010010', '111101111101111', '111101111001111'];
const HOLO = NEON.cyan, ROPE = [176, 166, 140], POST = BODY.steel;
const LOADS = ['#a8503c', '#3f7284', '#b8923a', '#4a7a58', '#6a5a8c', '#b86a30'];
const SEA = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const QUAY_B = -24;            // the quay edge, px seaward of the hull's middle (one tile of water: QUAY_GAP)
const DECK_Z = 8, HULL_A = 13, HULL_B = 3;   // the hull's deck height and its mooring cleats (barge.js: hover 4 + 5 thick)

/** The bay frame: P(a, b, z) -> world px in the sprite, a along the bay (0 at the hull's middle), b seaward. */
function frame(p) {
  const L = Math.max(1, ((p && p.len) | 0) || 2) * 16, alongX = (p && p.dir) !== 'y';
  const A = alongX ? [1, 0] : [0, 1], S = SEA[(((p && p.face) | 0) + 1) & 3], C = alongX ? [L / 2, 8] : [8, L / 2];
  const P = (a, b, z = 0) => [C[0] + A[0] * a + S[0] * b, C[1] + A[1] * a + S[1] * b, z];
  return { L, P, sea: (((p && p.face) | 0) + 1) & 3, C, S };
}
const atQuay = p => p && p.row != null && (p.row | 0) === 0;
/** The quay crane's frame (sts.js) over a hull at the quay, or null: its waterside legs 3 tiles inland of the hull row. */
function craneOf(p) {
  if (!atQuay(p) || p.face == null) return null;
  const { sea, C, S } = frame(p);
  return frameOf(sea, C[0] - S[0] * 48, C[1] - S[1] * 48);
}
export function extent(p, style) {
  const { L, P } = frame(p), b0 = atQuay(p) ? QUAY_B - 8 : -4, z1 = atQuay(p) ? 32 : 36, pts = [P(-L / 2 - 12, b0), P(L / 2 + 12, b0), P(-L / 2 - 12, 6), P(L / 2 + 12, 6)];
  const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), e = boxExt(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), -2, z1, 4), M = craneOf(p);
  if (!M) return e;
  const k = craneExt(M, false);
  return [Math.min(e[0], k[0]), Math.min(e[1], k[1]), Math.max(e[2], k[2]), Math.max(e[3], k[3])];
}
/** A thin line between two world points, sagging by `sag` px at its middle. */
function line(c, A, B, sag, col, lit, a = 255) {
  let prev = null;
  for (let k = 0; k <= 32; k++) {
    const u = k / 32, q = view(A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u - sag * Math.sin(Math.PI * u));
    if (prev && prev[0] === q[0] && prev[1] === q[1]) continue;
    (lit ? c.glow : c.set).call(c, q[0], q[1], col, a);
    prev = q;
  }
}
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const { L, P } = frame(p), c = canvasOf(...extent(p, style)), M = craneOf(p), quay = atQuay(p);
  const n = Math.max(0, Math.min(99, (p && (p.n ?? p.v)) | 0)), ds = n > 9 ? [Math.floor(n / 10), n % 10] : [n];
  const ropeCol = lit ? [96, 92, 112] : ROPE, ropeA = lit ? 200 : 255;
  let holo;
  if (quay) {
    // guide lights along the quay edge (cyan; amber at the bow and stern posts)
    for (let a = -L / 2 - 12; a <= L / 2 + 12; a += 4) {
      const end = Math.abs(Math.abs(a) - (L / 2 + 4)) < 2, col = end ? NEON.amber : HOLO, [x, y] = view(...P(a, QUAY_B - 2, 1));
      lit ? c.glow(x, y, col, end ? 255 : 190) : c.set(x, y, col.map(v => v * 0.55));
    }
    // a bollard at the bow and the stern, its line to the hull's cleat on the quay side
    for (const s of [-1, 1]) {
      const [bx, by] = P(s * (L / 2 + 4), QUAY_B - 4);
      box(c, bx, by, 1.5, 1.5, 0, 4, { ...solid(POST), deco: (f, a, b, z) => (z === 3 && f !== 'top' ? BODY.steel[4] : null) });
      line(c, [bx, by, 4], P(s * HULL_A, -HULL_B, DECK_Z), 2, ropeCol, false, ropeA);
    }
    // projector on the quay at the middle of the berth
    const [px, py] = P(0, QUAY_B - 6);
    box(c, px, py, 1.5, 1.5, 0, 3, { ...solid(BODY.concrete), deco: (f, a, b, z) => (z === 2 && f !== 'top' ? { col: HOLO, glow: lit, a: 255 } : null) });
    if (lit) for (let z = 4; z < 14; z += 2) c.glow(...view(px, py, z), HOLO, 40);
    holo = view(px, py, 18);
  } else {
    // a mooring buoy off the bow and the stern, each with its line to the hull
    for (const s of [-1, 1]) {
      const [bx, by] = P(s * (L / 2 + 6), 0);
      box(c, bx, by, 1.5, 1.5, -1, 3, { top: lt(NEON.amber, 0.1), l: [150, 96, 40], r: [110, 70, 30] });
      const [x, y] = view(bx, by, 3); (lit ? c.glow : c.set).call(c, x, y - 1, NEON.amber, lit ? 220 : 255);
      line(c, [bx, by, 2], P(s * (HULL_A + 2), 0, DECK_Z - 3), 1, ropeCol, false, ropeA);
    }
    holo = view(...P(0, 0, 22));
  }
  if (M) {
    // shore power (cyan, live) and fuel (amber) lines from the hookup under the crane, sagging over the quay edge to the hull
    for (const [b, col, a0] of [[-2, NEON.cyan, 3], [2.5, NEON.amber, 2]]) {
      let prev = null;
      for (let k = 0; k <= 24; k++) {
        const u = k / 24, a = a0 + (48 - HULL_B - 1 - a0) * u, z = Math.max(2, 7 + (DECK_Z - 7) * u - 6 * Math.sin(Math.PI * u)), q = view(...M(a, b, z));
        if (prev && (prev[0] !== q[0] || prev[1] !== q[1])) (lit ? c.glow : c.set).call(c, q[0], q[1], lit ? col : col.map(v => v * 0.6), lit ? 230 : 255);
        prev = q;
      }
    }
    drawCrane(c, M, { up: false, lit, load: LOADS[(((p.n ?? p.v) | 0) + 2) % LOADS.length] });
  }
  // hologram: scaled 3x5 digits (2 px per pixel) in screen space, scanlines every other row, a frame bar underneath
  const [hx, hy] = holo, dw = ds.length * 7 - 1, x0 = hx - (dw >> 1), y0 = hy - 10;
  ds.forEach((d, i) => { for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (DIGITS[d][r * 3 + k] === '1')
    for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) { const x = x0 + i * 7 + k * 2 + q, y = y0 + r * 2 + j, col = j ? lt(HOLO, 0.1) : lt(HOLO, 0.5); lit ? c.glow(x, y, col, j ? 190 : 255) : c.set(x, y, [24, 140, 170], j ? 170 : 215); } });
  for (let x = x0 - 1; x <= x0 + dw; x++) (lit ? c.glow : c.set).call(c, x, y0 + 12, HOLO, lit ? 130 : 120);
  c.flush(g, fx, fy, eg);
}
