// Comms lattice mast (stands in for a windmill): steel lattice, dishes, blinking red aircraft lights, short concrete base with a shed.
import { canvasOf, ramp, hex, dk, hash01, iso, BODY, NEON, dims, bodyH, accentOf, extentOf, box, winFn, faceSW, neon, halo, line } from './kit.js';

export const name = 'mast';
export const frames = 1;
export const emissive = true;

const BASE = 8, TOP = 22;
export function extent(p, style) { const d = dims(p); return extentOf(d, bodyH(d) + TOP + 10); }

function build(c, d, lit, style) {
  const { w, h } = d, H = bodyH(d), acc = accentOf(d, style), st = BODY.steel, con = BODY.concrete;
  // concrete pad over the whole footprint
  box(c, { x0: 0.04, y0: 0.04, x1: w - 0.04, y1: h - 0.04, z0: 0, z1: 4 }, { rp: con, top: (x, y, tx, ty) => ((Math.floor(tx * 2) + Math.floor(ty * 2)) % 2 ? con[2] : con[3]) });
  const [cx, cy0] = iso(w / 2, h / 2, 4), M = H - 6;
  const hw0 = Math.min(13, 6 + 2 * d.m), hwAt = z => Math.max(1, Math.round(hw0 + (1 - hw0) * (z / M)));
  const R = k => c.set.bind(c);
  // mast base block
  box(c, { x0: w / 2 - 0.5, y0: h / 2 - 0.5, x1: w / 2 + 0.5, y1: h / 2 + 0.5, z0: 4, z1: BASE }, { rp: con });
  const Z0 = BASE - 4;
  // back legs, braces, front leg
  const pL = z => [cx - hwAt(z), cy0 - Z0 - z], pR = z => [cx + hwAt(z), cy0 - Z0 - z], pF = z => [cx, cy0 - Z0 - z + Math.round(hwAt(z) / 2)];
  const seg = (a, b, col) => line(a[0], a[1], b[0], b[1], (x, y) => c.set(x, y, col));
  const P = 14;
  for (let z = 0; z + P <= M; z += P) {
    seg(pL(z), pR(z + P), st[1]); seg(pR(z), pL(z + P), st[1]);
    seg(pL(z), pR(z), st[1]);
  }
  for (let z = 0; z <= M; z++) { c.set(...pL(z), st[3]); c.set(...pR(z), st[2]); }
  for (let z = 0; z + P <= M; z += P) { seg(pL(z), pF(z + P), st[2]); seg(pF(z), pR(z + P), st[2]); seg(pF(z), pF(z + P), st[2]); }
  for (let z = 0; z <= M; z++) { c.set(...pF(z), st[4]); c.set(pF(z)[0] + 1, pF(z)[1], st[3]); }
  // platforms with dishes and aircraft lights
  const plats = [Math.round(M * 0.45), Math.round(M * 0.78), M];
  plats.forEach((z, i) => {
    const [x, y] = pL(z), hw = hwAt(z) + 3;
    for (let k = -hw; k <= hw; k++) { c.set(cx + k, y, st[4]); c.set(cx + k, y + 1, st[1]); }
    if (i < 2) {
      const dx = i ? -1 : 1, ex = cx + dx * (hw + 4), ey = y - 4;
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (a * a + b * b <= 10) c.set(ex + a, ey + b, a * a + b * b > 6 ? st[4] : st[2]);
      c.set(ex, ey, st[0]); c.set(ex - dx, ey, st[3]);
      c.set(ex - dx * 3, ey + 4, st[2]);
      const lx = cx - dx * hw;
      halo(c, lit, lx, y - 1, [255, 50, 60], 50);
      if (lit) c.glow(lx, y - 2, [255, 60, 70]);
      if (lit) c.glow(lx, y - 1, hash01(d.v, i) > 0.4 ? [255, 60, 70] : [255, 60, 70], hash01(d.v, i, 2) > 0.5 ? 255 : 150); else c.set(lx, y - 1, hex('#8a2a38'));
    }
  });
  // top: antenna and a bright light
  const [tx, ty] = pL(M);
  for (let k = 1; k <= TOP; k++) c.set(cx, ty - k, k % 7 === 3 ? st[4] : st[3]);
  for (const o of [-3, 3]) for (let k = 0; k < 6; k++) c.set(cx + o, ty - 8 - k, st[2]);
  c.set(cx - 3, ty - 8, st[3]); c.set(cx + 3, ty - 8, st[3]);
  halo(c, lit, cx, ty - TOP - 1, [255, 50, 60], 70);
  neon(c, lit, cx, ty - TOP - 1, [255, 70, 80]); neon(c, lit, cx, ty - TOP, [255, 70, 80]);
  // equipment shed in the south corner of the pad
  const sh = { x0: Math.max(0.3, w * 0.5 - 0.5), x1: Math.max(0.3, w * 0.5 - 0.5) + 1.1, y0: h - 1.5, y1: h - 0.45, z0: 4, z1: 17 };
  box(c, sh, {
    rp: con,
    W: (u, v, x, y, hh) => { if (u > 5 && u < 11 && v < 9) { neon(c, lit, x, y, lit ? [255, 200, 110] : hex('#3a3a50')); return; } c.set(x, y, v === hh - 1 || u === 0 ? con[3] : con[2]); if (v === hh - 2 && u > 2 && u < 14) neon(c, lit, x, y, acc); },
    E: (u, v, x, y, hh) => c.set(x, y, v === hh - 1 ? con[2] : con[1]),
  });
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, bodyH(d) + TOP + 10));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), H = bodyH(d), sx = Math.max(0.3, d.w * 0.5 - 0.5);
  return { door: iso(sx + 0.3, d.h - 0.45, 5), ridge: iso(d.w / 2, d.h / 2, H + TOP), windows: [iso(sx + 0.55, d.h - 0.45, 8)] };
}
