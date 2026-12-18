// Slender stepped tower with neon edge lines on its vertical corners and a spire.
import { canvasOf, ramp, hex, hash01, iso, BODY, NEON, dims, bodyH, accentOf, extentOf, inset, box, winFn, neon, halo, rimNeon, cornerNeon, windowPoints } from './kit.js';

export const name = 'tower-spire';
export const frames = 1;
export const emissive = true;

const SPIRE = 64;
export function extent(p, style) { const d = dims(p); return extentOf(d, bodyH(d) + SPIRE + 8); }

function sections(d) {
  const { w, h } = d, H = bodyH(d), cuts = [0, 0.3, 0.55, 0.75, 0.9, 1], fs = [0, 0.1, 0.35, 0.6, 0.85];
  return fs.map((f, i) => ({ x0: inset(w, f), y0: inset(h, f), x1: w - inset(w, f), y1: h - inset(h, f), z0: Math.round(H * cuts[i]), z1: Math.round(H * cuts[i + 1]) }));
}

function build(c, d, lit, style) {
  const acc = accentOf(d, style), H = bodyH(d), secs = sections(d);
  const rp = d.v % 2 ? BODY.plum : BODY.slate, trim = BODY.steel;
  secs.forEach((b, k) => {
    const len = (b.x1 - b.x0) * 16, lenE = (b.y1 - b.y0) * 16, base = { seed: d.v * 3 + k, lit, cw: 4, ch: 7, ww: 2, wh: 4, ox: 2, oy: 3, litFrac: 0.42, topPad: 3 };
    box(c, b, {
      rp,
      W: (u, v, x, y, h) => { winFn(c, { ...base, wall: rp[2], edge: rp[3], len, face: 0, h })(u, v, x, y); if (v === h - 3 || v === h - 4) c.set(x, y, v === h - 3 ? rp[0] : trim[2]); },
      E: (u, v, x, y, h) => { winFn(c, { ...base, wall: rp[1], edge: rp[1], len: lenE, face: 1, h })(u, v, x, y); if (v === h - 3 || v === h - 4) c.set(x, y, v === h - 3 ? rp[0] : trim[1]); },
    });
    // neon corner lines (south corner full strength, west and east corners the same colour)
    cornerNeon(c, lit, b.x1, b.y1, b.z0 + 2, b.z1 - 1, acc);
    cornerNeon(c, lit, b.x0, b.y1, b.z0 + 2, b.z1 - 1, acc);
    cornerNeon(c, lit, b.x1, b.y0, b.z0 + 2, b.z1 - 1, acc);
    if (k > 0) rimNeon(c, lit, b, acc, 1);
  });
  // spire
  const t = secs[4], cx0 = (t.x0 + t.x1) / 2, cy0 = (t.y0 + t.y1) / 2, [cx, cy] = iso(cx0, cy0, H);
  box(c, { x0: cx0 - 0.3, y0: cy0 - 0.3, x1: cx0 + 0.3, y1: cy0 + 0.3, z0: H, z1: H + 10 }, { rp: trim });
  for (let k = 0; k < SPIRE; k++) {
    const y = cy - 10 - k, wd = k < 12 ? 1 : 0;
    for (let i = -wd; i <= wd; i++) c.set(cx + i, y, k < 12 ? (i < 0 ? trim[3] : trim[1]) : trim[3]);
    if (k === 22 || k === 34) { c.set(cx - 2, y, trim[2]); c.set(cx + 2, y, trim[2]); }
  }
  halo(c, lit, cx, cy - 10 - SPIRE, acc, 70);
  neon(c, lit, cx, cy - 10 - SPIRE, acc); neon(c, lit, cx, cy - 11 - SPIRE, NEON.white);
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, bodyH(d) + SPIRE + 8));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), H = bodyH(d), s = sections(d);
  return { door: iso(d.w / 2, d.h, 5), ridge: iso(d.w / 2, d.h / 2, H + SPIRE), windows: windowPoints(s[1], [H * 0.2, H * 0.3, H * 0.4, H * 0.5, H * 0.6, H * 0.7]) };
}
