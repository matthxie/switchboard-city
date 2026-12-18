// Big civic building: a wide podium (3 floors, lit lobby band, big neon logo) with a tall tower on top.
import { canvasOf, ramp, hex, dk, hash01, iso, clamp, BODY, NEON, dims, bodyH, accentOf, extentOf, box, winFn, faceSW, neon, halo, rimNeon, windowPoints } from './kit.js';

export const name = 'megatower';
export const frames = 1;
export const emissive = true;

const ANT = 40;
export function extent(p, style) { const d = dims(p); return extentOf(d, bodyH(d) + ANT + 8); }

const LOGO = ['..#####..', '.##...##.', '##.###.##', '##.#.#.##', '##.###.##', '.##...##.', '..#####..'];
function parts(d) {
  const { w, h } = d, H = bodyH(d), pz = Math.min(42, Math.max(28, Math.round(H * 0.3))), ix = clamp(w * 0.22, 0.4, 2), iy = clamp(h * 0.22, 0.4, 2);
  const pod = { x0: 0.05, y0: 0.05, x1: w - 0.05, y1: h - 0.05, z0: 0, z1: pz };
  const mk = (a, z0, z1) => ({ x0: ix + a, y0: iy + a, x1: w - ix - a, y1: h - iy - a, z0, z1 });
  const t1 = mk(0, pz, Math.round(pz + (H - pz) * 0.78)), t2 = mk(Math.min(0.5, (w - 2 * ix) * 0.18), t1.z1, H);
  return { pod, t1, t2, pz, H };
}

function build(c, d, lit, style) {
  const acc = accentOf(d, style), { pod, t1, t2, pz, H } = parts(d), con = BODY.concrete, gl = ramp('#1f4f7c'), glE = ramp(dk(hex('#1f4f7c'), 0.3));
  const pl = (pod.x1 - pod.x0) * 16, pe = (pod.y1 - pod.y0) * 16;
  const lobbyC = lit ? [255, 196, 110] : hex('#6c7ea0');
  box(c, pod, {
    rp: con,
    top: (x, y, tx, ty) => ((Math.floor(tx * 2) + Math.floor(ty * 2)) % 2 ? con[3] : con[2]),
    W: (u, v, x, y) => {
      if (v < 13 && v > 1 && u > 2 && u < pl - 2 && u % 10 !== 0) { neon(c, lit, x, y, v < 3 ? dk(lobbyC, 0.3) : lobbyC); return; }   // lit lobby band
      if (v === pz - 1 || v === 13) c.set(x, y, con[4]);
      else if (v > 14 && v < pz - 3 && u > 2 && u < pl - 2) winFn(c, { wall: con[2], edge: con[2], lit, seed: d.v, cw: 6, ch: 7, ww: 4, wh: 3, ox: 3, oy: 17, litFrac: 0.5, face: 0, topPad: 3 })(u, v - 0, x, y);
      else c.set(x, y, u === 0 ? con[3] : con[2]);
    },
    E: (u, v, x, y) => {
      if (v < 13 && v > 1 && u > 2 && u < pe - 2 && u % 10 !== 0) { neon(c, lit, x, y, v < 3 ? dk(lobbyC, 0.4) : dk(lobbyC, 0.15)); return; }
      if (v === pz - 1 || v === 13) c.set(x, y, con[3]);
      else if (v > 14 && v < pz - 3 && u > 2 && u < pe - 2) winFn(c, { wall: con[1], edge: con[1], lit, seed: d.v, cw: 6, ch: 7, ww: 4, wh: 3, ox: 3, oy: 17, litFrac: 0.5, face: 1, topPad: 3 })(u, v, x, y);
      else c.set(x, y, con[1]);
    },
  });
  rimNeon(c, lit, pod, acc, 1);
  // big neon logo plaque on the podium's SW face, between the lobby and the roof
  const lw = LOGO[0].length * 2 + 14, tx0 = pod.x0 + (pl - lw - 2) / 32, z0 = 15;
  if (pz >= 36) faceSW(tx0, tx0 + (lw + 2) / 16, pod.y1, z0, z0 + 16, (u, v, x, y) => {
    c.set(x, y, dk(BODY.slate[0], 0.1));
    const a = u - 2, b = v - 1;
    if (a >= 0 && a < 18 && b >= 0 && b < 14 && LOGO[6 - (b >> 1)][a >> 1] === '#') neon(c, lit, x, y, acc);
    else if (a >= 20 && a < lw && b >= 3 && b < 5) neon(c, lit, x, y, NEON.white);
    else if (a >= 20 && a < lw - 4 && b >= 8 && b < 10) neon(c, lit, x, y, acc);
  });
  const tw = (b, k) => {
    const L = (b.x1 - b.x0) * 16, E = (b.y1 - b.y0) * 16, o = { lit, seed: d.v * 5 + k, cw: 4, ch: 6, ww: 3, wh: 4, ox: 1, oy: 2, litFrac: 0.42, tones: [0.25, 0.6, 0.15], topPad: 2 };
    box(c, b, {
      rp: gl,
      W: (u, v, x, y, h) => winFn(c, { ...o, wall: gl[0], edge: gl[1], glassR: gl, len: L, face: 0, h })(u, v, x, y),
      E: (u, v, x, y, h) => winFn(c, { ...o, wall: glE[0], edge: glE[1], glassR: glE, len: E, face: 1, h })(u, v, x, y),
    });
    rimNeon(c, lit, b, k ? acc : NEON.cyan, 1);
  };
  tw(t1, 0); tw(t2, 1);
  const cx0 = (t2.x0 + t2.x1) / 2, cy0 = (t2.y0 + t2.y1) / 2, [cx, cy] = iso(cx0, cy0, H);
  for (let k = 0; k < ANT; k++) c.set(cx, cy - k, k < 28 ? BODY.steel[3] : BODY.steel[2]);
  halo(c, lit, cx, cy - ANT, [255, 60, 70], 60);
  neon(c, lit, cx, cy - ANT, [255, 70, 80]);
}

export function draw(g, p, fx, fy, t, lit, style, eg) {
  const d = dims(p), c = canvasOf(...extentOf(d, bodyH(d) + ANT + 8));
  build(c, d, !!lit, style);
  c.outline();
  c.flush(g, fx, fy, eg);
}
export function anchors(p, style) {
  const d = dims(p), { pod, t1, H, pz } = parts(d);
  return { door: iso(d.w / 2, d.h - 0.05, 6), ridge: iso(d.w / 2, d.h / 2, H + ANT), windows: [iso(d.w * 0.25, d.h - 0.05, 7), iso(d.w * 0.5, d.h - 0.05, 7), iso(d.w * 0.75, d.h - 0.05, 7), ...windowPoints(t1, [pz + 20, pz + 45, pz + 70])].slice(0, 6) };
}
