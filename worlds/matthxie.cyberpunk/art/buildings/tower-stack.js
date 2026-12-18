// Stacked offset boxes (capsule hotel): many small windows, a holo billboard panel with a bright pictogram on the SW side.
import { canvasOf, ramp, hex, dk, hash01, iso, BODY, NEON, dims, bodyH, accentOf, extentOf, box, winFn, faceSW, neon, halo, rimNeon, windowPoints } from './kit.js';

export const name = 'tower-stack';
export const frames = 1;
export const emissive = true;

export function extent(p, style) { const d = dims(p); return extentOf(d, bodyH(d) + 16); }

const CH = 20;
const PICS = [
  ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..'],   // arrow up
  ['#.....#', '##...##', '#######', '#.###.#', '#######', '.#####.', '..###..'],   // cup
  ['.#####.', '#.....#', '#.###.#', '#.#.#.#', '#.###.#', '#.....#', '.#####.'],   // eye
  ['#......', '###....', '#####..', '#######', '#####..', '###....', '#......'],   // play
];
function capsules(d) {
  const { w, h } = d, H = bodyH(d), n = Math.max(3, Math.round(H / CH)), out = [];
  for (let i = 0; i < n; i++) {
    const a = [0, 0.3, 0.6][Math.floor(hash01(d.v, i, 1) * 3)], b = [0, 0.25, 0.5][Math.floor(hash01(d.v, i, 2) * 3)];
    out.push({ x0: 0.08 + a, x1: w - 0.08 - b, y0: [0.08, 0.3, 0.5][Math.floor(hash01(d.v, i, 3) * 3)], y1: h - (hash01(d.v, i, 4) > 0.5 ? 0.15 : 0.4), z0: i * CH, z1: i === n - 1 ? H : (i + 1) * CH - 1 });
  }
  return out;
}
function panelOf(d) {
  const H = bodyH(d), pw = 24, ph = 30, tx0 = Math.max(0.2, d.w * 0.5 - 0.75);
  return { tx0, tx1: tx0 + pw / 16, ty: d.h, z0: Math.round(H * 0.3), z1: Math.round(H * 0.3) + ph };
}

function build(c, d, lit, style) {
  const acc = accentOf(d, style), H = bodyH(d), cs = capsules(d), pals = [BODY.concrete, BODY.teal, BODY.slate, BODY.plum];
  cs.forEach((b, i) => {
    const rp = pals[(i + d.v) % 4], len = (b.x1 - b.x0) * 16, lenE = (b.y1 - b.y0) * 16, base = { seed: d.v * 9 + i, lit, cw: 5, ch: 6, ww: 3, wh: 3, ox: 2, oy: 3, litFrac: 0.55, topPad: 2, tones: [0.45, 0.3, 0.25] };
    box(c, b, {
      rp,
      W: (u, v, x, y, h) => winFn(c, { ...base, wall: rp[2], edge: rp[3], len, face: 0, h })(u, v, x, y),
      E: (u, v, x, y, h) => winFn(c, { ...base, wall: rp[1], edge: rp[1], len: lenE, face: 1, h })(u, v, x, y),
    });
    if (hash01(d.v, i, 8) > 0.6) rimNeon(c, lit, b, hash01(d.v, i, 9) > 0.5 ? acc : NEON.cyan, 1);
  });
  // holo billboard: a flat panel floating in front of the SW face
  const pn = panelOf(d), pic = PICS[d.v % PICS.length], at = (a, b) => { const i = Math.floor(a / 2), j = 6 - Math.floor(b / 2); return i >= 0 && i < 7 && j >= 0 && j < 7 && pic[j][i] === '#'; };
  faceSW(pn.tx0, pn.tx1, pn.ty, pn.z0, pn.z1, (u, v, x, y) => {
    const edge = u === 0 || u === 23 || v === 0 || v === 29;
    if (edge) { neon(c, lit, x, y, acc); return; }
    c.set(x, y, lit ? dk(hex('#0a2a44'), 0.1) : hex('#223a5c'));
    if (at(u - 5, v - 8)) neon(c, lit, x, y, NEON.white);
    else if (v > 4 && v < 7 && u > 3 && u < 20 && lit) c.glow(x, y, dk(acc, 0.3));
    else if (v > 4 && v < 7 && u > 3 && u < 20) c.set(x, y, dk(acc, 0.55));
  });
  const [ax, ay] = iso(pn.tx0, pn.ty, pn.z1);
  c.set(ax + 3, ay + 1, BODY.steel[3]); c.set(ax + 21, ay + 11, BODY.steel[3]);
  c.set(ax + 3, ay + pn.z1 - pn.z0 + 1, BODY.steel[2]);
  // roof: antenna mast with a light
  const t = cs[cs.length - 1], [cx, cy] = iso((t.x0 + t.x1) / 2, (t.y0 + t.y1) / 2, H);
  for (let k = 0; k < 14; k++) c.set(cx, cy - k, BODY.steel[3]);
  neon(c, lit, cx, cy - 14, [255, 70, 80]);
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, bodyH(d) + 16));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), H = bodyH(d), pn = panelOf(d);
  return { door: iso(d.w / 2, d.h - 0.15, 5), ridge: iso(d.w / 2, d.h / 2, H + 14), windows: [iso((pn.tx0 + pn.tx1) / 2, pn.ty, (pn.z0 + pn.z1) / 2), ...windowPoints({ x0: 0.1, x1: d.w - 0.1, y0: 0.3, y1: d.h - 0.15 }, [H * 0.1, H * 0.7, H * 0.2, H * 0.8, H * 0.55]).slice(0, 5)] };
}
