// Engine prop art: runecrane (a lifting tower of the arcane: two carved stone pylons with glowing rune bands, a great
// timber beam bound in bronze run out over the berth, a crate borne up under its tip on a shaft of blue light). p:
// { w, h tiles (default 2x3; the beam runs along y, out past the footprint's south edge) }. Foot = the footprint's north
// corner. anchors.trolley: the beam's tip over the load; anchors.apex: the crystal over the near pylon.
import { Surf, ramp, rgbOf, V, dimsOf, boxExtent, line } from './_yard-kit.js';

export const name = 'runecrane';
export const frames = 1;
const BAND = ramp('#8a6a3c'), STONE = ramp('#958f94'), CAP = ramp('#6d6678'), WOOD = ramp('#8a5a35'), BRONZE = ramp('#b98a3e'), CRATE = ramp('#b07a42');
const RUNE = rgbOf('#6fd3ff'), CORE = rgbOf('#e4f9ff'), DEEP = rgbOf('#2f6f9e'), ROPE = rgbOf('#4a3428');
const BZ = 70, OUT = 40, BACK = 14, PZ = 80;
export function extent(p) { const [w, h] = dimsOf(p, 2, 3); return boxExtent([[0, -BACK - 8, w * 16, h * 16 + OUT + 4, 0, PZ + 22]]); }

/** Small carved glyphs, 3x5. */
const GLYPHS = [['101', '111', '010', '010', '010'], ['010', '101', '010', '101', '010'], ['110', '101', '110', '100', '100'], ['111', '001', '010', '100', '111']];

/** One pylon about (cx, cy): a stepped foot, a tapering shaft with rune bands, a pointed cap and a floating crystal. */
function pylon(s, cx, cy, seed) {
  const block = (r, z0, z1, R, tex) => s.box(cx - r, cy - r, cx + r, cy + r, z0, z1, R, tex);
  const course = R => (f, x, y, base) => (f !== 't' && ((y - (x >> 1) * (f === 'l' ? 1 : -1)) % 7 === 0) ? R[f === 'l' ? 1 : 0] : base);
  block(7, 0, 5, CAP);
  block(6, 5, 9, STONE);
  // bottom up, the shaft above each band drawn over it, so a band reads as a flush collar rather than a ledge
  const BANDS = [[5.25, 14], [4.75, 38], [4.25, 57]];
  const shaft = (z0, z1) => { const r = z0 < 24 ? 5 : z0 < 48 ? 4.5 : 4; block(r, z0, z1, STONE, course(STONE)); };
  shaft(9, 13);
  BANDS.forEach(([r, z], k) => {
    block(r, z - 1, z, BRONZE);
    block(r, z, z + 9, CAP);
    block(r, z + 9, z + 10, BRONZE);
    for (const [f, n] of [['l', 0], ['r', 1]]) {
      const gl = GLYPHS[(seed + k + n) % GLYPHS.length];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) {
        if (gl[j][i] !== '1') continue;
        const q = f === 'l' ? V(cx - 1.5 + i, cy + r, z + 7 - j) : V(cx + r, cy + 1.5 - i, z + 7 - j);
        s.set(q[0], q[1], f === 'l' ? (j === 2 ? CORE : RUNE) : RUNE);
      }
    }
    shaft(z + 10, k < 2 ? BANDS[k + 1][1] - 1 : PZ);
  });
  block(5.5, PZ, PZ + 3, CAP);
  const apex = [cx, cy, PZ + 11];
  s.wpoly([[cx - 4.5, cy + 4.5, PZ + 3], [cx + 4.5, cy + 4.5, PZ + 3], apex], CAP[3]);
  s.wpoly([[cx + 4.5, cy + 4.5, PZ + 3], [cx + 4.5, cy - 4.5, PZ + 3], apex], CAP[1]);
}

/** The floating crystal above a pylon. */
function crystal(s, cx, cy) {
  const [x, y] = V(cx, cy, PZ + 16).map(Math.round);
  [1, 3, 5, 5, 3, 3, 1].forEach((n, j) => { for (let i = 0; i < n; i++) s.set(x - (n >> 1) + i, y - 4 + j, i < n >> 1 ? CORE : i === n >> 1 ? RUNE : DEEP); });
}

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 3), X = w * 16, Y = h * 16, s = new Surf(extent(p)), cx = X / 2;
  const py = Y / 2 + 4, yF = Y + OUT, yB = -BACK, ty = yF - 6, a = 4, b = X - 4;
  pylon(s, a, py, 0);
  // the lintel the beam rests on
  s.box(a, py - 3, b, py + 3, BZ - 6, BZ, WOOD);
  s.box(a, py - 3, b, py + 3, BZ - 7, BZ - 6, BRONZE);
  line(s, [a + 4, py, BZ - 20], [cx - 3, py, BZ - 7], WOOD[1]);
  // the stone counterweight slung at the tail
  s.box(cx - 6, yB - 2, cx + 6, yB + 10, BZ - 9, BZ + 1, CAP);
  s.box(cx - 6, yB + 2, cx + 6, yB + 5, BZ - 9, BZ + 2, BRONZE);
  // the great beam, with its bronze straps and shod tip
  s.box(cx - 4, yB, cx + 4, yF, BZ, BZ + 7, WOOD, (f, x, y, base) => (f === 't' ? WOOD[x % 7 === 0 ? 2 : 3] : f === 'r' && x % 9 === 0 ? WOOD[0] : base));
  line(s, [cx + 4, yB, BZ + 3], [cx + 4, yF, BZ + 3], WOOD[0]);
  for (let y = yB + 14; y < yF - 12; y += 18) s.box(cx - 4.5, y, cx + 4.5, y + 2, BZ - 0.5, BZ + 7.5, BAND);
  s.box(cx - 5, yF - 6, cx + 5, yF + 1, BZ - 1, BZ + 8, BAND);
  pylon(s, b, py, 2);
  // the stays: bronze rods from the near pylon's shoulder down to the tip and the tail
  for (const end of [[cx, yF - 8, BZ + 8], [cx, yB + 4, BZ + 7]]) { line(s, [b, py, PZ + 3], end, BRONZE[2]); line(s, [b, py, PZ + 2], [end[0], end[1], end[2] - 1], ROPE); }
  crystal(s, a, py); crystal(s, b, py);
  // the rune stone set under the tip
  const [tx, tyy] = V(cx, ty, BZ - 1).map(Math.round);
  s.ell(tx + 0.5, tyy + 1, 4.5, 3, BRONZE[1]); s.ell(tx + 0.5, tyy + 2, 3, 2, RUNE); s.rect(tx - 1, tyy + 1, 3, 1, CORE);
  s.outline();
  // the floating load
  const load = new Surf(extent(p)), LZ = 24;
  load.box(cx - 7, ty - 7, cx + 7, ty + 7, LZ, LZ + 12, CRATE, (f, x, y, base) => (f !== 't' && x % 5 === 0 ? CRATE[0] : base));
  for (const z of [LZ + 2, LZ + 10]) { line(load, [cx - 7, ty + 7, z], [cx + 7, ty + 7, z], BRONZE[3]); line(load, [cx + 7, ty + 7, z], [cx + 7, ty - 7, z], BRONZE[1]); }
  { const [x, y] = V(cx, ty + 7, LZ + 8).map(Math.round); GLYPHS[1].forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === '1') load.set(x - 1 + i, y + j, RUNE); }); }
  load.outline();
  // the shaft of light: translucent, widening downward, over empty air and faintly over the load
  const put = (x, y, c, al) => {
    const i = ((y - s.y0) * s.w + (x - s.x0)) * 4;
    if (x < s.x0 || y < s.y0 || x >= s.x0 + s.w || y >= s.y0 + s.h) return;
    if (s.d[i + 3] === 255) { for (let k = 0; k < 3; k++) s.d[i + k] += (c[k] - s.d[i + k]) * al / 255; return; }
    if (al > s.d[i + 3]) { s.d[i] = c[0]; s.d[i + 1] = c[1]; s.d[i + 2] = c[2]; s.d[i + 3] = al; }
  };
  const top = tyy + 4, bot = Math.round(V(cx, ty, LZ - 10)[1]);
  const shaft = over => {
    for (let y = top; y <= bot; y++) {
      const k = (y - top) / (bot - top), half = Math.round(3 + 12 * k), fade = 1 - 0.85 * k;
      for (let x = tx - half; x <= tx + half; x++) {
        const edge = Math.abs(x - tx) / (half + 0.5);
        put(x, y, edge > 0.75 ? CORE : RUNE, Math.round((over ? 38 : edge > 0.75 ? 120 : 80) * fade));
      }
    }
  };
  shaft(false);
  for (let i = 0; i < load.d.length; i += 4) if (load.d[i + 3]) for (let k = 0; k < 4; k++) s.d[i + k] = load.d[i + k];
  shaft(true);
  for (const [dx, dy] of [[-9, 14], [8, 9], [-5, 26], [11, 34], [-13, 40], [4, 50], [-2, 8]]) { put(tx + dx, top + dy, CORE, 255); put(tx + dx + 1, top + dy, RUNE, 160); put(tx + dx - 1, top + dy, RUNE, 160); put(tx + dx, top + dy - 1, RUNE, 160); put(tx + dx, top + dy + 1, RUNE, 160); }
  s.blit(g, fx, fy);
}
export const anchors = p => {
  const [w, h] = dimsOf(p, 2, 3);
  return { trolley: V(w * 8, h * 16 + OUT - 6, BZ).map(Math.round), apex: V(w * 16 - 4, h * 8 + 4, PZ + 16).map(Math.round) };
};
