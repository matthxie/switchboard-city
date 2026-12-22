// Engine prop art: feeder (a small container vessel: a long steel hull, containers stowed in bays forward, the bridge
// block and the funnel aft). It is the hull a big PR's token wears at a terminal berth (render/craft-art.js, the world's
// `hull`). p: { head 'S'|'E'|'W'|'N' (bow +y, +x, -x, -y), accent hex (funnel band), load 0..1 (bays filled), flag?: hex
// (a pennant on the bridge mast) }. Foot = the hull's middle at the waterline; the hull is 72 px (4.5 tiles) long.
import { ramp, rgbOf, h2, BOX_COLS, V } from './_yard-kit.js';
import { Surf, drawRig } from './_rig-kit.js';

export const name = 'feeder';
export const frames = 1;
export const LEN = 72;
const HULL = ramp('#2f4a62'), BOTTOM = ramp('#8e3a2e'), DECK = ramp('#7d7a74'), HOUSE = ramp('#ece8de'), GLASS = rgbOf('#3d5687');
const INK = rgbOf('#1d1233'), MAST = rgbOf('#3a3440');
const HEADS = { E: 0, S: 1, W: 2, N: 3 };
const headOf = p => (p && HEADS[p.head] != null ? HEADS[p.head] : 1);
export function extent() { return [-56, -60, 56, 32]; }

export function draw(g, p, fx, fy) {
  const v = headOf(p), s = new Surf(extent()), load = Math.max(0, Math.min(1, Number.isFinite(p?.load) ? p.load : 1));
  const accent = p && typeof p.accent === 'string' && /^#[0-9a-f]{6}$/i.test(p.accent) ? ramp(p.accent) : ramp('#c8423a');
  const seed = h2(String(p?.v ?? 0).length, p?.v | 0, 5);
  const parts = [
    [[-36, -7, 28, 7, -3, 1], BOTTOM], [[-36, -7, 28, 7, 1, 6], HULL],
    [[28, -5, 33, 5, -2, 6], HULL], [[33, -3, 36, 3, -1, 6], HULL],
    [[-36, -7, 28, 7, 6, 6.5], DECK],
    // the bridge block aft with its funnel
    [[-33, -6, -22, 6, 6, 21], HOUSE, (f, x, y, b) => (f !== 't' && (y % 4 === 0) ? GLASS : b)],
    [[-35, -2.5, -30, 2.5, 18, 27], accent, (f, x, y, b) => (f !== 't' && (y % 5 < 2) ? INK : b)],
  ];
  // containers: bays of 8 px forward of the bridge, three rows across, stowed one to three high; a part load fills the
  // bays from aft
  const bays = 6, filled = Math.round(load * bays);
  for (let i = 0; i < filled; i++) for (let r = 0; r < 3; r++) {
    const hgt = 1 + ((h2(i, r, seed) >>> 4) % 3), a0 = -20 + i * 8;
    for (let k = 0; k < hgt; k++) {
      const R = BOX_COLS[h2(i * 3 + r, k, seed) % BOX_COLS.length];
      parts.push([[a0 + 0.5, -6 + r * 4 + 0.3, a0 + 7.5, -2 + r * 4 - 0.3, 6.5 + k * 4, 10 + k * 4], R]);
    }
  }
  drawRig(s, v, parts);
  // the bridge mast with the PR's pennant
  const F = [[1, 0], [0, 1], [-1, 0], [0, -1]][v], at = (a, z) => V(a * F[0], a * F[1], z);
  const [mx, my] = at(-27, 21);
  for (let z = 0; z < 9; z++) s.set(mx, my - z, MAST);
  if (p && typeof p.flag === 'string' && /^#[0-9a-f]{6}$/i.test(p.flag)) { const c = rgbOf(p.flag); for (let i = 1; i <= 5; i++) for (let j = 0; j < 3 - (i >> 1); j++) s.set(mx + i, my - 8 + j, c); }
  s.outline();
  s.blit(g, fx, fy);
}
