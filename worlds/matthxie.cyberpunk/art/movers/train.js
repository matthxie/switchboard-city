// One monorail car on the track. Pivot: the track top at the car's centre (the caller lifts it by RAIL_Z): the car's
// underside sits at y = 0 and it rises from there. ~1 tile long (16 world px), a lit window band, a nose light on the
// front car, a tail light on the rear one.
// p: { head: 'E'|'S'|'W'|'N', car: 0 front, 1 middle, 2 rear, ang?: heading in radians (0 = +x, pi/2 = +y; any of the
//      mover's headings, else head), bank?: -1 | 0 | 1 (leans into a curve: towards -b or +b of the heading) }
import { canvasOf } from '../px.js';
import { BODY, WINDOW_LIT } from '../palette.js';
import { view, neonCell, accentOf, boxExt } from '../props/_kit.js';
import { solid } from './_solid.js';

export const name = 'train';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return boxExt(-10, -10, 10, 10, -1, 16, 3); }
const HEAD_ANG = { E: 0, S: Math.PI / 2, W: Math.PI, N: -Math.PI / 2 };
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const ang = Number.isFinite(p && p.ang) ? p.ang : HEAD_ANG[p && p.head] ?? 0, car = Math.max(0, Math.min(2, (p && p.car) | 0));
  const co = Math.cos(ang), si = Math.sin(ang), bank = Math.sign((p && p.bank) | 0);
  const rot = (a, b) => [a * co - b * si, a * si + b * co];
  const loc = (x, y) => [x * co + y * si, -x * si + y * co];
  const R = BODY.steel, W = 4, WL = WINDOW_LIT[1], neon = neonCell(lit, accentOf(p, style, 1)), c = canvasOf(...extent(p, style));
  // front car tapers ahead (+a); the rear tapers behind (-a); the middle is straight
  const hw = a => (car === 0 && a > 3 ? Math.max(2, W - (a - 3) * 0.55) : car === 2 && a < -3 ? Math.max(2, W - (-3 - a) * 0.55) : W);
  const shape = (a0, a1, hwf) => (x, y) => { const [a, b] = loc(x, y); return a >= a0 && a <= a1 && Math.abs(b) <= hwf(a) ? [a, b] : null; };
  const BOX = [-10, -10, 10, 10];
  solid(c, { box: BOX, at: shape(-7, 7, () => 1.6), z0: 0, z1: 2, top: BODY.slate[2], l: BODY.slate[1], r: BODY.slate[0] });   // bogie
  const lean = bank ? rot(0, bank * 0.11) : null;
  solid(c, {
    box: BOX, at: shape(-8, 8, hw), z0: 2, z1: 13, top: R[4], l: R[3], r: R[1], lean,
    deco: (f, a, b, z) => {
      if (f === 'top') return Math.abs(b) < 0.8 ? R[3] : null;
      if (z === 3) return neon;
      if (z >= 7 && z <= 9) {
        if (((a + 40) % 5 + 5) % 5 < 1) return R[2];                          // window mullions
        return lit ? { col: z === 7 ? WL[1] : WL[2], glow: true } : (z === 7 ? BODY.teal[3] : BODY.teal[4]);
      }
      if (z === 2) return R[0];
      return null;
    },
  });
  const tip = (a, z) => { const k = z - 2, [x, y] = rot(a, 0); return view(x + (lean ? lean[0] * k : 0), y + (lean ? lean[1] * k : 0), z); };
  const lamp = (a, z, col) => { const [x, y] = tip(a, z); (lit ? c.glow : c.set).call(c, x, y, col); (lit ? c.glow : c.set).call(c, x - 1, y, col); };
  // a lamp shows only on the end that faces the viewer (+x or +y): the far end's is behind the body
  const facing = a => { const [x, y] = rot(a, 0); return x + y > -2; };
  if (car === 0 && facing(8)) lamp(8, 6, [242, 240, 255]);
  if (car === 2 && facing(-8)) lamp(-8, 6, [255, 42, 58]);
  c.outline();
  if (lit && car === 0 && facing(8)) { const [x, y] = tip(9, 6), [ux, uy] = rot(1, 0), sx = Math.sign(ux - uy) || 1; for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [2, 0], [3, 1]]) c.glow(x + sx * dx, y + dy, [242, 240, 255], 60); }
  c.flush(g, fx, fy, eg);
}
