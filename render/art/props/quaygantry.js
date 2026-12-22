// Engine prop art: quaygantry (a container gantry crane: two A-framed portals on the wharf, a boom run out over the berth
// in front and back over the yard, a machinery house on the back reach, the trolley with its cab and spreader over the
// water). p: { w, h tiles (default 2x3; the boom runs along y, out past the footprint's south edge) }. Foot = the
// footprint's north corner. anchors.trolley: the trolley; anchors.apex: the warning lamp on top.
import { Surf, ramp, rgbOf, V, dimsOf, boxExtent, line } from './_yard-kit.js';

export const name = 'quaygantry';
export const frames = 1;
const LEG = ramp('#4a7cb4'), BOOM = ramp('#ddd8cc'), HOUSE = ramp('#e8e4da'), DARK = ramp('#3a3a44'), SPREAD = ramp('#d9a23a');
const RED = rgbOf('#c83a2e'), GLASS = rgbOf('#5a74a8'), ROPE = rgbOf('#2a2430');
const BZ = 66, OUT = 44, BACK = 22;
export function extent(p) { const [w, h] = dimsOf(p, 2, 3), e = boxExtent([[0, -BACK, w * 16, h * 16 + OUT, 0, BZ + 30]]); return e; }

export function draw(g, p, fx, fy) {
  const [w, h] = dimsOf(p, 2, 3), X = w * 16, Y = h * 16, s = new Surf(extent(p)), cx = X / 2;
  const y0 = 4, y1 = Y - 4, yF = Y + OUT, yB = -BACK;
  // the back reach and the machinery house (drawn first: it is behind the portals)
  s.box(cx - 4, yB, cx + 4, y0 + 2, BZ, BZ + 5, BOOM);
  s.box(cx - 6, yB + 1, cx + 6, yB + 13, BZ + 5, BZ + 13, HOUSE, (f, x, y, base) => (f === 'l' && Math.abs(y - (V(0, yB + 13, BZ + 9)[1] + (x - V(0, yB + 13)[0]) / 2)) < 1 ? LEG[2] : base));
  // the portals: legs, sill beams and diagonal braces; the land legs first
  const leg = (x, y) => s.box(x - 2, y - 2, x + 2, y + 2, 0, BZ, LEG);
  leg(3, y0); leg(X - 3, y0);
  s.box(1, y0 - 2, X - 1, y0 + 2, BZ - 8, BZ - 4, LEG);
  for (const x of [3, X - 3]) { line(s, [x, y0, 6], [x, y1, BZ - 6], LEG[1]); s.box(x - 2, y0, x + 2, y1, BZ - 4, BZ, LEG); }
  // the A-frame over the land legs, its stays to both ends of the boom
  const apex = [cx, y0 + 2, BZ + 28];
  line(s, [cx - 4, y0, BZ + 5], apex, LEG[0]); line(s, [cx + 4, y0 + 4, BZ + 5], apex, LEG[1]);
  line(s, apex, [cx, yF - 4, BZ + 5], DARK[2]); line(s, apex, [cx, yB + 2, BZ + 13], DARK[2]);
  leg(3, y1); leg(X - 3, y1);
  s.box(1, y1 - 2, X - 1, y1 + 2, BZ - 8, BZ - 4, LEG);
  // the boom out over the water, red and white at its tip
  s.box(cx - 4, y0 + 2, cx + 4, yF, BZ, BZ + 5, BOOM);
  for (let a = y0 + 4; a < yF - 10; a += 6) line(s, [cx - 4, a, BZ + 1], [cx - 4, a + 3, BZ + 4], BOOM[1]);
  for (let a = yF - 10; a < yF; a += 0.5) for (let z = BZ; z < BZ + 5; z++) { const [x, y] = V(cx + 4, a, z); s.set(x, y, Math.floor((yF - a) / 3) & 1 ? RED : BOOM[3]); }
  // the trolley over the berth, its cab, ropes and spreader
  const ty = Y + OUT / 2;
  s.box(cx - 5, ty - 4, cx + 5, ty + 4, BZ - 3, BZ, DARK);
  s.box(cx - 3, ty - 2, cx + 3, ty + 3, BZ - 11, BZ - 3, HOUSE, (f, x, y, base) => (f === 'l' ? GLASS : base));
  for (const dx of [-3, 3]) line(s, [cx + dx, ty, BZ - 11], [cx + dx, ty, 28], ROPE);
  s.box(cx - 7, ty - 2, cx + 7, ty + 2, 26, 28, SPREAD);
  { const [x, y] = V(...apex); s.set(x, y - 1, RED); s.set(x, y - 2, RED); }
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = p => { const [, h] = dimsOf(p, 2, 3); return { trolley: V(16, h * 16 + OUT / 2, BZ).map(Math.round), apex: V(16, 6, BZ + 28).map(Math.round) }; };
