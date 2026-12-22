// Engine prop art: galleon (a great three-masted carrack: tarred wooden hull, high stern castle and forecastle, sails
// half furled on the yards, a gilded stern, cargo in the waist). It is the hull a big PR's token wears at a terminal
// berth. p: { head 'S'|'E'|'W'|'N' (bow +y, +x, -x, -y), accent hex (hull strake and sail stripe), load 0..1 (waist
// filled), flag?: hex (pennant at the mainmast head), v (cargo variety) }. Foot = the hull's middle at the waterline.
// Modelled on a 72 px keel and drawn at SCALE, so the hull is 52 px (3.25 tiles) and the whole vessel, bowsprit and
// stern lantern included, about 63 px: berths 5 tiles apart leave clear water between neighbours.
import { Solid, ramp, rgbOf, h2 } from './oxcart.js';

export const name = 'galleon';
export const frames = 1;
export const LEN = 72;
export const SCALE = 0.72;
export function extent() { return [-44, -66, 44, 26]; }

const HULL = ramp('#94603a'), TAR = ramp('#46303a'), WALE = ramp('#5c3a2c'), DECK = ramp('#b08a5c'), GOLD = ramp('#e2ab3c');
const SAIL = ramp('#e4d8b4'), MAST = ramp('#70482e'), CRATE = ramp('#b8824a'), BALE = ramp('#cbb586'), BARREL = ramp('#8f5a34');
const PORT = rgbOf('#241630'), ROPE = rgbOf('#3d2c36'), GLASS = rgbOf('#3d5687'), GLOW = rgbOf('#ffd477');
const HEADS = { E: 0, S: 1, W: 2, N: 3 };
const HEX = /^#[0-9a-f]{6}$/i;

/** Piecewise-linear interpolation through [[x, y], ...]. */
const along = pts => x => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = pts[i - 1], [c, d] = pts[i]; return b + (d - b) * (x - a) / (c - a); }
  return pts[pts.length - 1][1];
};
const beam = along([[-36, 8.5], [-27, 12], [-10, 13.5], [12, 13], [24, 10], [31, 6], [36, 0.6]]);
// the sides: [from, to, rail height at from, at to]
const RUNS = [[-36, -27, 30, 27], [-27, -15, 23, 21], [-15, 17, 13, 13], [17, 31, 21, 22], [31, 36, 16, 18]];
/** Half-width at height z: tucked in at the waterline, tumbling home above the wale. */
const flare = along([[0, 0.72], [4, 0.95], [8, 1], [30, 0.78]]);

export function draw(g, p, fx, fy, t, lit) {
  const v = p && HEADS[p.head] != null ? HEADS[p.head] : 1, s = new Solid(extent(), v);
  s.k = SCALE;
  const accent = ramp(p && typeof p.accent === 'string' && HEX.test(p.accent) ? p.accent : '#c8423a');
  const flag = p && typeof p.flag === 'string' && HEX.test(p.flag) ? rgbOf(p.flag) : accent[3];
  const load = Math.max(0, Math.min(1, Number.isFinite(p?.load) ? p.load : 1)), seed = p?.v | 0;
  const pane = lit ? GLOW : GLASS;

  for (const [a0, a1, h0, h1] of RUNS) {
    const top = a => h0 + (h1 - h0) * (a - a0) / (a1 - a0);
    for (const k of [-1, 1]) s.surf((u, w) => {
      const a = a0 + (a1 - a0) * u, z = w * top(a);
      return [a, k * beam(a) * flare(z), z];
    }, (u, w) => {
      const a = a0 + (a1 - a0) * u, z = w * top(a), tn = s.tone(s.W(0, k, 0.25));
      if (z < 3) return TAR[tn];
      if (z > top(a) - 1.3) return GOLD[tn + 1];
      if (z > top(a) - 4.2) return accent[tn];
      if (Math.abs(z - 4) < 0.8) return WALE[tn];
      if (z > 5.5 && z < 8.6 && a > -24 && a < 26) { const m = ((a + 40) % 8); if (m < 2.6) return z > 7.7 ? GOLD[tn] : PORT; }
      if (z > 12 && z < 15.5 && (a < -17 || a > 20) && ((a + 41) % 5) < 2) return pane;
      return Math.floor(z) % 3 === 0 ? HULL[Math.max(0, tn - 1)] : HULL[tn];
    });
    // the deck inside the rail
    s.surf((u, w) => { const a = a0 + (a1 - a0) * u, z = top(a) - 2.5; return [a, (w * 2 - 1) * beam(a) * flare(z), z]; },
      u => (Math.floor(u * (a1 - a0) / 3) % 2 ? DECK[2] : DECK[3]));
  }
  // cross walls at the steps of the castles, with doors and lit windows
  const wall = (a, z1, stern) => s.surf((u, w) => { const z = w * z1; return [a, (u * 2 - 1) * beam(a) * flare(z), z]; }, (u, w) => {
    const z = w * z1, tn = s.tone(s.W(1, 0, 0)), x = Math.abs(u * 2 - 1);
    if (z < 3) return TAR[tn];
    if (z > z1 - 1.6 || x > 0.88) return GOLD[tn + 1];
    if (stern) {
      if ((z > 14 && z < 19) || (z > 22 && z < 26)) return (u * 9 % 2) < 1.15 ? pane : GOLD[tn];
      if (Math.abs(z - 11) < 1 || Math.abs(z - 20.5) < 0.7) return accent[tn + 1];
      return Math.floor(z) % 3 === 0 ? HULL[tn] : HULL[tn + 1];
    }
    if (z > z1 - 8 && z < z1 - 3 && x > 0.3 && x < 0.62) return pane;
    if (z > z1 - 10 && z < z1 - 3 && x < 0.16) return PORT;
    return Math.floor(u * 10) % 2 ? HULL[tn] : HULL[tn + 1];
  });
  wall(-36, 30, true);
  wall(-27, 27, false);
  wall(-15, 21, false);
  wall(17, 21, false);
  wall(31, 22, false);
  // the stern lantern, the rudder and the beakhead
  for (const k of [-1, 1]) { s.line([-35.5, k * 6, 30], [-36.5, k * 6, 33], MAST[2], 2); s.box(-38, k * 6 - 1.2, -35.5, k * 6 + 1.2, 33, 36, GOLD); s.dot(-35.4, k * 6, 34.5, pane, 1.5); }
  s.box(-38, -0.8, -36, 0.8, 0, 11, TAR);
  s.line([33, 0, 11], [41, 0, 15], GOLD[2], 2);
  s.line([33, 0, 16], [49, 0, 27], MAST[3], 2);                  // bowsprit

  // cargo in the waist, filled from aft
  const slots = [];
  for (const a of [-11, -4, 9]) for (const b of [-5.5, 0, 5.5]) slots.push([a, b]);
  const n = Math.round(load * slots.length);
  for (let i = 0; i < n; i++) {
    const [a, b] = slots[i], h = h2(i, 7, seed) >>> 3, kind = h % 3, z = 10.5;
    if (kind === 0) s.box(a - 2.8, b - 2.5, a + 2.8, b + 2.5, z, z + 6 + (h % 3), CRATE, (f, u, w, tn) => (u < 0.14 || u > 0.86 || w > 0.82 ? WALE[tn] : null));
    else if (kind === 1) s.ball(a, b, z + 2.8, 3.2, 2.7, 3.4, BALE, (x, y, zz, tn) => (Math.abs(x - a) < 0.6 ? WALE[tn] : null));
    else s.surf((u, w) => [a + 2.5 * Math.cos(u * 6.283), b + 2.5 * Math.sin(u * 6.283), z + w * 6.5], (u, w) => (w > 0.85 || Math.abs(w - 0.45) < 0.08 ? TAR[2] : BARREL[u < 0.5 ? 3 : 1]));
  }

  // masts, yards and half-furled sails
  const mast = (a, z0, z1) => { s.line([a, 0, z0], [a, 0, z1], MAST[2], 2); s.line([a, -0.7, z0], [a, -0.7, z1], MAST[1]); };
  const sail = (a, z, half, drop) => {
    s.line([a + 0.8, -half - 1.5, z], [a + 0.8, half + 1.5, z], MAST[1], 2, 0.4);
    // the canvas: scalloped foot where the brails gather it up
    s.surf((u, w) => {
      const x = u * 2 - 1, d = drop * (1 - 0.3 * Math.abs(Math.sin(u * Math.PI * 3)));
      return [a + 1.2 + 3 * w * (1 - x * x * 0.7), x * half * (1 - 0.06 * (1 - w)), z - w * d];
    }, (u, w) => {
      const tn = s.faces(1, 0) ? 3 : 2;
      if (w > 0.38 && w < 0.68) return accent[tn - 1];
      if (w < 0.16) return SAIL[tn + 1];                                // the rolled part on the yard
      return (u * 6 % 1) < 0.1 || w > 0.9 ? SAIL[tn - 1] : SAIL[tn];
    }, 0.2);
  };
  const top = (a, z) => s.box(a - 2.2, -2.8, a + 2.2, 2.8, z, z + 2.5, WALE, (f, u, w, tn) => (w > 0.6 ? GOLD[tn] : null));
  mast(20, 18, 62); sail(20, 45, 12, 12); sail(20, 58, 8, 7); top(20, 46);
  mast(0, 10, 75); sail(0, 46, 16, 15); sail(0, 67, 10.5, 11); top(0, 49);
  mast(-25, 24, 62);
  // the mizzen's lateen, furled on its slanting yard
  s.line([-13, 1, 39], [-35, 1, 60], MAST[1], 1, 1);
  s.surf((u, w) => { const th = w * 6.283, r = 1.7 * Math.sin(u * Math.PI) + 0.5; return [-15 - 18 * u, 1.2 + r * Math.cos(th), 40 + 17 * u + r * Math.sin(th)]; },
    (u) => ((u * 6 % 1) < 0.18 ? accent[2] : SAIL));

  // standing rigging
  const rope = (p0, p1) => s.thin(p0, p1, ROPE);
  rope([0, 0, 73], [20, 0, 47]); rope([20, 0, 61], [48, 0, 27]); rope([0, 0, 73], [-25, 0, 50]); rope([-25, 0, 61], [-36, 0, 32]);
  for (const k of [-1, 1]) {
    for (const d of [-7, -3]) rope([0, 0, 49], [d, k * 12.5, 13]);
    rope([20, 0, 46], [17, k * 10, 21]); rope([-25, 0, 46], [-29, k * 9, 27]);
  }
  // pennant streaming aft from the mainmast head
  for (let i = 0; i <= 13; i++) for (let j = 0; j <= Math.max(0, 4 - (i / 3 | 0)); j++) s.dot(-i * 0.9, 0, 76.5 - j - Math.round(Math.sin(i / 2.5)), flag, 1);
  s.dot(0, 0, 76.5, GOLD[4], 2);
  s.finish(g, fx, fy);
}
