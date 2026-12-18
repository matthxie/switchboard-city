// A tower under construction: bare steel frame floors, scaffold, a crane arm, work lights (glow at night).
import { levelOf } from '../district.js';
import { canvasOf, ramp, hex, dk, hash01, iso, BODY, NEON, dims, accentOf, extentOf, inset, box, winFn, faceSW, faceSE, topFace, neon, halo, line } from './kit.js';

export const name = 'site';
export const frames = 1;
export const emissive = true;

const FL = 20, CRANE = 64;
// a site is as tall as the class its lot will hold (district.js): a walk-up in a neighbourhood, an office in a city core
const SITE_H = [44, 64, 110, 170];
const bodyH = d => SITE_H[levelOf({ tier: d.tier, homes: d.homes, rank: d.rank, core: d.core, hash: d.v })] + 6 * (d.v % 3);
const dimsOf = p => ({ ...dims(p), tier: Math.max(0, p?.tier | 0), homes: p?.homes | 0, rank: p?.rank ?? null, core: Number.isFinite(p?.core) ? p.core : 1 });
export function extent(p, style) {
  const d = dimsOf(p), e = extentOf(d, Math.round(bodyH(d) * 0.85) + CRANE + 12), cx = (d.w - d.h) * 8;
  return [Math.min(e[0], cx - 30), e[1], Math.max(e[2], cx + 62), e[3]];
}
const frame = d => ({ x0: inset(d.w, 0.25), y0: inset(d.h, 0.25), x1: d.w - inset(d.w, 0.25), y1: d.h - inset(d.h, 0.25) });
const nFloors = d => Math.max(2, Math.round((bodyH(d) * 0.85) / FL));

function build(c, d, lit, style) {
  const { w, h } = d, f = frame(d), n = nFloors(d), con = BODY.concrete, st = BODY.steel, acc = accentOf(d, style), amber = [255, 179, 71];
  // ground pad with hoarding fence
  box(c, { x0: 0.04, y0: 0.04, x1: w - 0.04, y1: h - 0.04, z0: 0, z1: 2 }, { rp: BODY.asphalt, top: (x, y, tx, ty) => (hash01(x, y) > 0.9 ? BODY.asphalt[2] : BODY.asphalt[1]) });
  const clad = Math.min(2, n - 1), lights = [];
  const colTop = k => k * FL + 3;
  const col = (tx, ty, z0, z1, cc) => { const [x, y] = iso(tx, ty, 0); for (let z = z0; z < z1; z++) { c.set(Math.round(x), y - 1 - z, cc); c.set(Math.round(x) + 1, y - 1 - z, dk(cc, 0.25)); } };
  for (let k = 0; k < n; k++) {
    const z0 = 2 + k * FL, zs = z0 + 3;
    const slab = { x0: f.x0, y0: f.y0, x1: f.x1, y1: f.y1, z0: z0, z1: zs };
    // columns of this storey (back to front)
    const z1 = k < n - 1 ? z0 + FL : z0 + FL - 4;
    const wallLen = (f.x1 - f.x0) * 16, wallLenE = (f.y1 - f.y0) * 16;
    if (k === 0) { // the storey above the slab is open except at the first two storeys, which are clad
    }
    if (k < clad) {
      const o = { lit, seed: d.v * 5 + k, cw: 6, ch: 8, ww: 3, wh: 4, ox: 3, oy: 4, litFrac: 0.2, topPad: 4 };
      faceSW(f.x0, f.x1, f.y1, zs, z1, (u, v, x, y) => winFn(c, { ...o, wall: con[2], edge: con[3], len: wallLen, face: 0, h: z1 - zs })(u, v, x, y));
      faceSE(f.x1, f.y0, f.y1, zs, z1, (u, v, x, y) => winFn(c, { ...o, wall: con[1], edge: con[1], len: wallLenE, face: 1, h: z1 - zs })(u, v, x, y));
    } else {
      col(f.x0, f.y0, zs, z1, st[1]);
      col(f.x1, f.y0, zs, z1, st[2]);
      col(f.x0, f.y1, zs, z1, st[3]);
      col(f.x1, f.y1, zs, z1, st[3]);
      // diagonal bracing on every second storey, both visible faces
      if (k % 2 === 1) {
        const a = iso(f.x0, f.y1, zs), b = iso(f.x1, f.y1, z1), a2 = iso(f.x1, f.y1, zs), b2 = iso(f.x1, f.y0, z1);
        line(a[0] + 1, a[1] - 1, b[0], b[1], (x, y) => c.set(x, y, st[2]));
        line(a2[0] + 1, a2[1] - 1, b2[0], b2[1], (x, y) => c.set(x, y, st[1]));
      }
      if (lit || true) { const wl = iso(f.x0 + 0.1 + hash01(d.v, k) * (f.x1 - f.x0 - 0.2), f.y1 - 0.1, zs + 6); if (k % 2 === 0) lights.push(wl); }
    }
    box(c, slab, { rp: con, top: (x, y, tx, ty) => (hash01(Math.floor(tx * 3), Math.floor(ty * 3), k) > 0.93 ? con[2] : con[3]) });
    // a safety rail line (amber) on the SW edge of open slabs
    if (k >= clad) faceSW(f.x0, f.x1, f.y1, zs, zs + 4, (u, v, x, y) => { if (v === 3 || (u % 8 === 0 && v > 0)) neon(c, false, x, y, amber); });
  }
  // scaffold on the SE face: poles and planks
  const sx = f.x1 + 0.14, top = n * FL - FL;
  faceSE(sx, f.y0 + 0.2, f.y1 - 0.2, 2, top, (u, v, x, y) => { if (u % 14 === 1 || v % 10 === 9) c.set(x, y, v % 10 === 9 ? [196, 150, 70] : st[3]); });
  // cranes
  const H = 2 + n * FL, [cx, cy] = iso((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, H);
  const hw = 3;
  for (let z = 0; z < CRANE; z++) { c.set(cx - hw, cy - z, st[3]); c.set(cx + hw, cy - z, st[2]); if (z % 8 === 0) line(cx - hw, cy - z, cx + hw, cy - z - 8, (x, y) => c.set(x, y, st[1])); }
  const jy = cy - CRANE;
  line(cx - 18, jy - 9, cx + 46, jy + 23, (x, y) => { c.set(x, y, st[4]); c.set(x, y + 1, st[2]); });
  line(cx - 18, jy - 7, cx + 46, jy + 25, (x, y) => { if (x % 6 === 0) c.set(x, y + 1, st[1]); });
  for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) c.set(cx - 20 + a, jy - 11 + b + (a >> 1), st[1]);   // counterweight
  for (let a = -2; a <= 2; a++) for (let b = 0; b < 4; b++) c.set(cx + a, jy - 2 - b, b === 0 ? st[4] : amber.map(v => v * 0.8));   // cab
  line(cx, jy - 3, cx, jy - 12, (x, y) => c.set(x, y, st[3]));
  line(cx, jy - 12, cx - 18, jy - 8, (x, y) => c.set(x, y, st[2]));
  // trolley, cable, hook, load
  const hx = cx + 30, hy = jy + 14;
  line(hx, hy + 2, hx, hy + 26, (x, y) => c.set(x, y, st[2]));
  for (let a = 0; a < 7; a++) for (let b = 0; b < 4; b++) c.set(hx - 3 + a, hy + 27 + b, b === 0 ? amber : dk(amber, 0.35 + b * 0.05));
  neon(c, lit, hx, hy + 1, [255, 70, 80]);
  halo(c, lit, cx, jy - 12, [255, 60, 70], 60); neon(c, lit, cx, jy - 13, [255, 70, 80]);
  // work lights
  lights.slice(0, 6).forEach(([x, y]) => { halo(c, lit, x, y, [255, 230, 170], 60); neon(c, lit, x, y, [255, 240, 190]); neon(c, lit, x, y + 1, amber); });
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dimsOf(p), c = canvasOf(...extent(p, style));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dimsOf(p), f = frame(d), n = nFloors(d), pts = [];
  for (let k = 2; k < n && pts.length < 6; k += 2) pts.push(iso(f.x0 + (f.x1 - f.x0) * 0.5, f.y1 - 0.1, 8 + k * FL));
  return { door: iso(d.w / 2, d.h - 0.05, 3), ridge: iso(d.w / 2, d.h / 2, 2 + n * FL + CRANE), windows: pts };
}
