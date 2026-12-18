// Industrial shed: long and low, sawtooth or barrel roof, roller doors with hazard stripes, a loading bay, a rooftop fan
// and a dim sodium lamp.
import { canvasOf, ramp, hash01, iso, BODY, dims, spanH, extentOf, box, neon, halo, roofClutter, windowPoints, accentOf } from './kit.js';

export const name = 'warehouse';
export const frames = 1;
export const emissive = true;

const UP = 28, BAY = 0.6, ROOF = 8;
const WALLS = ['#5d6a7c', '#7a6a52', '#5f7466'].map(ramp), ROOFS = ['#8d98a8', '#9a8a72', '#8aa098'].map(ramp);
const hazard = (u, v) => ((u + v) % 6) < 3;
const wallH = p => spanH(p, 24, 40, 5) - ROOF;
const shedOf = (p, d) => ({ x0: 0.1, y0: 0.1, x1: d.w - 0.1, y1: d.h - 0.1 - BAY, z0: 0, z1: wallH(p) });
export function extent(p, style) { const d = dims(p); return extentOf(d, wallH(p) + ROOF + UP); }

function wallFace(c, lit, pal, fc, seed, len, bay) {
  const sh = fc ? 1 : 2;
  return (u, v, x, y, h) => {
    c.set(x, y, v === h - 1 ? pal[sh + 1] ?? pal[4] : v < 3 ? pal[sh - 1] : u % 2 ? pal[sh] : pal[Math.max(0, sh - 1)]);   // corrugation
    if (fc) {   // end wall: a hazard-edged man door and a high lit window
      if (u > 3 && u < 9 && v < 11) c.set(x, y, v > 9 || u === 4 || u === 8 ? (hazard(u, v) ? [236, 196, 40] : [30, 28, 36]) : BODY.slate[1]);
      if (v > h - 8 && v < h - 4 && u > 14 && u < len - 4 && u % 8 < 5) { if (lit) c.glow(x, y, [150, 210, 255], 200); else c.set(x, y, BODY.glass[2]); }
      return;
    }
    const k = Math.floor((u - 4) / 22), lu = u - 4 - k * 22;
    if (u < 4 || u + 16 > len || lu < -2 || lu > 15) return;
    const open = hash01(seed, k, 3) > 0.5 ? 4 : 0;
    if (lu >= 1 && lu < 13 && v < 13) {   // roller door, slatted
      if (v >= 12) c.set(x, y, hazard(u, v) ? [236, 196, 40] : [30, 28, 36]);
      else if (v < open) { if (lit) c.glow(x, y, [255, 190, 100], 230); else c.set(x, y, BODY.slate[0]); }
      else c.set(x, y, v % 2 ? BODY.steel[2] : BODY.steel[3]);
    } else if (lu === 0 || lu === 13) c.set(x, y, hazard(u, v) ? [236, 196, 40] : [30, 28, 36]);
  };
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), s = shedOf(p, d), HW = s.z1, c = canvasOf(...extentOf(d, HW + ROOF + UP)), pal = WALLS[d.v % 3], rp = ROOFS[d.v % 3];
  const lenW = Math.round((s.x1 - s.x0) * 16), lenE = Math.round((s.y1 - s.y0) * 16);
  // loading bay platform in front of the shed
  const bay = { x0: s.x0, x1: s.x1, y0: s.y1, y1: s.y1 + BAY, z0: 0, z1: 4 };
  box(c, bay, { rp: BODY.concrete, W: (u, v, x, y, h) => c.set(x, y, v < 2 ? (hazard(u, v) ? [236, 196, 40] : [30, 28, 36]) : u % 22 < 3 ? BODY.slate[0] : BODY.concrete[2]), E: (u, v, x, y) => c.set(x, y, BODY.concrete[1]) });
  box(c, s, { rp: pal, top: () => rp[3], W: wallFace(c, lit, pal, 0, d.v, lenW, bay), E: wallFace(c, lit, pal, 1, d.v, lenE, bay) });
  let fanB;
  if (d.v % 2) {   // sawtooth: slanted slices, glazed vertical face at the tooth's high end
    const per = 0.95, nt = Math.max(1, Math.round((s.x1 - s.x0) / per)), tw = (s.x1 - s.x0) / nt, N = 6;
    for (let k = 0; k < nt; k++) for (let i = 0; i < N; i++) {
      const b = { x0: s.x0 + k * tw + (tw * i) / N, x1: s.x0 + k * tw + (tw * (i + 1)) / N, y0: s.y0, y1: s.y1, z0: HW, z1: HW + 1 + i };
      box(c, b, { rp, top: (x, y, tx, ty) => (Math.floor(ty * 16) % 2 ? rp[3] : rp[2]), E: (u, v, x, y, h) => { if (i === N - 1 && v > h - 6 && v > 0) { if (lit) c.glow(x, y, [110, 160, 200], 120); else c.set(x, y, BODY.glass[v % 2 ? 3 : 2]); } else c.set(x, y, rp[1]); } });
      if (k === (nt >> 1) && i === N - 1) fanB = { ...b, y0: s.y0 + 0.2, y1: s.y1 - 0.2, z1: HW + 1 + i };
    }
  } else {   // barrel vault along x
    const N = 8;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * 2 - 1, b = { x0: s.x0, x1: s.x1, y0: s.y0 + ((s.y1 - s.y0) * i) / N, y1: s.y0 + ((s.y1 - s.y0) * (i + 1)) / N, z0: HW, z1: HW + 1 + Math.round(6 * Math.sqrt(1 - a * a)) };
      box(c, b, { rp, top: (x, y, tx, ty) => (Math.floor(tx * 8) % 2 ? rp[3] : rp[2]) });
      if (i === N >> 1) fanB = { ...b, x0: s.x0 + 0.3, x1: s.x1 - 0.3, y1: b.y0 + (b.y1 - b.y0) * 0.9 };
    }
  }
  roofClutter(c, lit, fanB, 'fan', d.v, accentOf(d, style));
  // sodium lamp on a pole at the end of the bay
  const [lx, ly] = iso(s.x1 - 0.15, bay.y1 - 0.12, bay.z1);
  for (let k = 0; k < 24; k++) c.set(lx, ly - k, BODY.steel[k % 8 < 4 ? 2 : 3]);
  for (let i = 1; i < 4; i++) c.set(lx - i, ly - 24, BODY.steel[3]);
  for (const [i, j] of [[-5, -23], [-4, -23], [-3, -23], [-4, -22], [-3, -22]]) neon(c, lit, lx + i, ly + j, j === -23 ? [255, 190, 90] : [255, 150, 50]);
  halo(c, lit, lx - 4, ly - 23, [255, 150, 50], 70); halo(c, lit, lx - 4, ly - 22, [255, 150, 50], 40);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), s = shedOf(p, d);
  return { door: iso(s.x0 + 0.5, s.y1 + BAY * 0.5, 4), ridge: iso(d.w / 2, d.h / 2, s.z1 + ROOF), windows: windowPoints(s, [s.z1 - 6, s.z1 - 8]) };
}
