// Engine prop art: exchange (the merchant guilds' hall: a stone arcade of round arches, a plastered upper floor with tall
// arched windows and guild banners, a steep tiled roof with dormers, and a clock and bell tower with a slate spire and a
// gilded weather vane at the +x end). p: { w, h tiles (default 4x3) }. Foot = the footprint's north corner.
// anchors.door: the middle arch's foot; anchors.flag: the vane.
import { Surf, ramp, rgbOf, V, dimsOf, footExtent, line, gable, h2, GLASS, GLASS_LIGHT } from './_yard-kit.js';

export const name = 'exchange';
export const frames = 1;
const STONE = ramp('#c9b28a'), TRIM = ramp('#eee2c6'), PLASTER = ramp('#e6d0a2'), ROOF = ramp('#a2483a'), SLATE = ramp('#42647a');
const DOOR = ramp('#5a3824'), GOLD = ramp('#e8b63c'), RED = ramp('#b23a3c'), BLUE = ramp('#35579c');
const DARK = rgbOf('#2a2032'), SHADOW = rgbOf('#4a3840'), CLOCK = rgbOf('#f6f0de'), INK = rgbOf('#2a2430');
const H = 34, ARC = 17;
export function extent(p) { const [w, h] = dimsOf(p, 4, 3); return footExtent(w, h, 0, 80, [4, 4, 4, 3]); }

const layout = (w, h) => {
  const X = w * 16, Y = h * 16, x0 = 2, y0 = 2, x1 = X - 3, y1 = Y - 4;
  return { X, Y, x0, y0, x1, y1, tx0: x1 - 16, tx1: x1 + 1, ty0: y1 - 15, ty1: y1 + 2 };
};

/** A painter for one wall: put(a, z, colour), a running left to right in view; face 'l' is +y (lit), 'r' is +x. */
const wall = (s, face, at, from) => (a, z, c) => {
  const [x, y] = face === 'l' ? V(from + a, at, z) : V(at, from - a, z);
  s.set(x, y, c);
};

/** A round-headed opening of half-width r centred on a, from z0 to the springing zs, in a stone surround. */
function arch(put, a, z0, zs, r, fill, rim) {
  for (let i = -r - 1; i <= r; i++) for (let z = z0; z <= zs + r + 1; z++) {
    const u = i + 0.5, v = z > zs ? z - zs : 0, d = Math.hypot(u, v);
    if (d <= r) put(a + i, z, fill(i, z));
    else if (d <= r + 1.2) put(a + i, z, rim);
  }
}

function banner(put, a, ztop, R) {
  for (let i = 0; i < 5; i++) for (let j = 0; j < 12; j++) {
    if (j === 11 && i === 2) continue;
    put(a + i, ztop - j, j < 1 ? GOLD[2] : (i === 2 && j > 2 && j < 8) || (j === 5 && i > 0 && i < 4) ? GOLD[3] : i < 2 ? R[3] : R[2]);
  }
  put(a - 1, ztop + 1, DARK); put(a + 5, ztop + 1, DARK);
  for (let i = 0; i < 5; i++) put(a + i, ztop + 1, DARK);
}

export function draw(g, p, fx, fy, t, lit) {
  const [w, h] = dimsOf(p, 4, 3), { x0, y0, x1, y1, tx0, tx1, ty0, ty1 } = layout(w, h), s = new Surf(extent(p));
  const glass = lit ? rgbOf('#f4c65e') : GLASS, glint = lit ? rgbOf('#ffe39a') : GLASS_LIGHT;
  const pane = (i, z) => (i === 0 || z % 5 === 0 ? TRIM[1] : i < 0 ? glint : glass);
  const inside = (i, z) => (z > 9 || i < -2 ? DARK : SHADOW);
  // ashlar ground floor, plaster above
  s.box(x0, y0, x1, y1, 0, ARC, STONE, (f, x, y, base) => {
    const z = Math.round(f === 'l' ? (x + 2 * y1) / 2 - y : (2 * x1 - x) / 2 - y);
    return f !== 't' && (z % 4 === 0 || (x + (z >> 2) * 4) % 9 === 0) ? (f === 'l' ? STONE[1] : STONE[0]) : base;
  });
  s.box(x0, y0, x1, y1, ARC, H, PLASTER);
  const front = wall(s, 'l', y1, x0), side = wall(s, 'r', x1, y1);
  const fw = tx0 - x0, sd = y1 - y0;
  // string course, cornice and quoins
  for (const [put, len, k] of [[front, x1 - x0, 1], [side, sd, 0]]) for (let a = 0; a < len; a++) {
    put(a, ARC, TRIM[2 + k]); put(a, ARC + 1, TRIM[1 + k]); put(a, H - 1, TRIM[2 + k]); put(a, H - 2, STONE[1]);
    if (a < 3 || a >= len - 3) for (let z = ARC + 2; z < H - 2; z++) if (((z / 3) | 0) % 2 === 0 || a === 0 || a === len - 1) put(a, z, STONE[2 + k]);
  }
  // the arcade and the windows over it
  const bays = Math.max(2, Math.floor(fw / 13)), bw = fw / bays;
  for (let i = 0; i < bays; i++) {
    const a = Math.round((i + 0.5) * bw);
    arch(front, a, 1, 9, 4, inside, TRIM[3]);
    front(a, 15, GOLD[2]); front(a - 1, 15, TRIM[4]);
    if (i === (bays >> 1)) for (let j = -3; j < 3; j++) for (let z = 1; z < 10; z++) front(a + j, z, j === 0 ? DOOR[0] : lit && z > 7 ? glass : j < 0 ? DOOR[3] : DOOR[2]);
    arch(front, a, 21, 28, 2, pane, TRIM[4]);
    for (let j = -3; j <= 3; j++) front(a + j, 20, TRIM[3]);
  }
  for (let i = 1; i < bays; i++) banner(front, Math.round(i * bw) - 2, 29, i % 2 ? RED : BLUE);
  for (let a = 9; a < sd - 18; a += 11) { arch(side, a, 3, 9, 3, inside, TRIM[2]); arch(side, a, 21, 28, 2, pane, TRIM[2]); }
  // the steep roof, its tile courses, ridge finial and dormers
  const rise = 19, ym = (y0 + y1) / 2;
  gable(s, x0, y0, x1, y1, H, H + rise, ROOF, PLASTER[1]);
  for (let x = x0 - 2; x <= x1 + 2; x++) for (let k = 0; k < 6; k++) if ((x + k * 3) % 5 === 0) {
    const q = (k + 0.5) / 6, [vx, vy] = V(x, ym + (y1 + 2 - ym) * q, H + rise - rise * q);
    s.set(vx, vy, ROOF[1]);
  }
  for (const dx of [fw * 0.27, fw * 0.66]) {
    const x = x0 + dx, y = y1 - 5, z = H + 4;
    s.box(x - 4, y - 7, x + 4, y, z, z + 7, PLASTER);
    s.wpoly([[x, y + 1, z + 13], [x + 5, y + 1, z + 6], [x + 5, y - 8, z + 6], [x, y - 8, z + 13]], SLATE[1]);
    s.wpoly([[x - 5, y + 1, z + 6], [x, y + 1, z + 13], [x, y - 8, z + 13], [x - 5, y - 8, z + 6]], SLATE[3]);
    s.wpoly([[x - 4, y, z + 7], [x + 4, y, z + 7], [x, y, z + 12]], PLASTER[2]);
    arch(wall(s, 'l', y, x), 0, z + 1, z + 5, 2, pane, TRIM[3]);
  }
  { const [vx, vy] = V(x0 - 1, ym, H + rise); s.rect(vx, vy - 4, 1, 4, DARK); s.rect(vx - 1, vy - 6, 3, 2, GOLD[2]); }
  // the gable end: a timber collar and a round window
  { line(s, [x1, y0 + 9, H + 9], [x1, y1 - 9, H + 9], DOOR[2]); line(s, [x1, ym, H + 9], [x1, ym, H + rise], DOOR[2]);
    const put = wall(s, 'r', x1, ym + 9);
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.hypot(i, j); if (d <= 4.2) put(9 + i, H + 6 + j, d > 2.8 ? TRIM[2] : i === 0 || j === 0 ? TRIM[1] : glass); } }
  // the tower
  const TH = 45;
  s.box(tx0, ty0, tx1, ty1, 0, TH, STONE, (f, x, y, base) => {
    const z = Math.round(f === 'l' ? (x + 2 * ty1) / 2 - y : (2 * tx1 - x) / 2 - y);
    return f !== 't' && (z % 4 === 0 || (x + (z >> 2) * 4) % 9 === 0) ? (f === 'l' ? STONE[1] : STONE[0]) : base;
  });
  const tf = wall(s, 'l', ty1, tx0), ts = wall(s, 'r', tx1, ty1), tw = tx1 - tx0;
  for (const [put, k] of [[tf, 1], [ts, 0]]) {
    for (let a = 0; a < tw; a++) for (const z of [ARC, H, TH - 2, TH - 1]) put(a, z, TRIM[z === TH - 2 ? 1 + k : 2 + k]);
    arch(put, 9, 1, 9, 4, inside, TRIM[2 + k]);
    if (!k) arch(put, 9, 21, 27, 2, pane, TRIM[2 + k]);
    // the belfry opening with its bell (under the cornice)
    arch(put, 9, H + 2, H + 6, 3, () => DARK, TRIM[2 + k]);
  }
  for (const put of [tf, ts]) for (const [i, z] of [[0, H + 7], [-1, H + 6], [0, H + 6], [-1, H + 5], [0, H + 5], [-2, H + 4], [-1, H + 4], [0, H + 4], [1, H + 4]]) put(9 + i, z, i < 0 ? GOLD[3] : GOLD[1]);
  // the clock on the lit face
  { const [x, y] = V(tx0 + 9, ty1, 25.5); s.ell(x, y, 5.6, 5.6, GOLD[1]); s.ell(x, y, 4.4, 4.4, lit ? rgbOf('#ffe39a') : CLOCK); s.rect(x, y - 3, 1, 3, INK); s.rect(x, y, 2, 1, INK); }
  // the spire: four steep faces (two seen), gilt apex and vane
  const cx = (tx0 + tx1) / 2, cy = (ty0 + ty1) / 2, apex = TH + 27, o = 1.5;
  s.wpoly([[tx0 - o, ty1 + o, TH], [tx1 + o, ty1 + o, TH], [cx, cy, apex]], SLATE[3]);
  s.wpoly([[tx1 + o, ty1 + o, TH], [tx1 + o, ty0 - o, TH], [cx, cy, apex]], SLATE[1]);
  s.wpoly([[tx0 - o, ty0 - o, TH], [tx0 - o, ty1 + o, TH], [cx, cy, apex]], SLATE[2]);
  line(s, [tx1 + o, ty1 + o, TH], [cx, cy, apex], SLATE[4]);
  line(s, [tx0 - o, ty1 + o, TH], [tx1 + o, ty1 + o, TH], GOLD[1]);
  line(s, [tx1 + o, ty1 + o, TH], [tx1 + o, ty0 - o, TH], GOLD[0]);
  { const [x, y] = V(cx, cy, apex);
    s.rect(x, y - 8, 1, 8, DARK); s.rect(x - 1, y - 2, 3, 2, GOLD[2]);
    s.rect(x - 3, y - 6, 8, 1, GOLD[2]); s.rect(x + 3, y - 8, 2, 2, GOLD[3]); s.set(x + 5, y - 7, GOLD[3]); s.rect(x - 4, y - 7, 2, 3, GOLD[1]);
    s.set(x, y - 9, GOLD[4]); }
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => {
  const [w, h] = dimsOf(p, 4, 3), L = layout(w, h), cy = (L.ty0 + L.ty1) / 2, fw = L.tx0 - L.x0, bays = Math.max(2, Math.floor(fw / 13));
  return { door: V(L.x0 + ((bays >> 1) + 0.5) * fw / bays, L.y1, 0).map(Math.round), flag: V((L.tx0 + L.tx1) / 2, cy, 81).map(Math.round) };
};
