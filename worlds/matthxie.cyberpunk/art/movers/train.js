// One monorail car on the track. Pivot: the track top at the car's centre (RAIL_Z already applied by the caller): the car's
// underside sits at y = 0 and it rises from there. ~1 tile long (16 world px), a lit window band, a nose light on the front car.
// p: { head: 'E'|'S'|'W'|'N', car: 0 front, 1 middle, 2 rear, v? }
import { canvasOf, hex } from '../px.js';
import { BODY, WINDOW_LIT, NEON } from '../palette.js';
import { prism, rotOf, view, neonCell, accentOf, boxExt } from '../props/_kit.js';

export const name = 'train';
export const frames = 1;
export const emissive = true;
export function extent(p, style) { return boxExt(-9, -9, 9, 9, -1, 16, 3); }
const HEADS = ['E', 'S', 'W', 'N'];
export function draw(g, p, fx, fy, t, lit, style, eg) {
  const head = HEADS.includes(p && p.head) ? p.head : 'E', car = Math.max(0, Math.min(2, (p && p.car) | 0)), rot = rotOf(head);
  const R = BODY.steel, W = 4, WL = WINDOW_LIT[1], neon = neonCell(lit, accentOf(p, style, 1)), c = canvasOf(...extent(p, style));
  // front car tapers ahead (+a); the rear tapers behind (-a); the middle is straight
  const hw = a => (car === 0 && a > 3 ? Math.max(2, W - (a - 3) * 0.55) : car === 2 && a < -3 ? Math.max(2, W - (-3 - a) * 0.55) : W);
  const shade = [R[4], R[3], R[2]];
  prism(c, { head, a0: -7, a1: 7, hw: 1.6, z0: 0, z1: 2, top: BODY.slate[2], l: BODY.slate[1], r: BODY.slate[0] });   // bogie
  prism(c, {
    head, a0: -8, a1: 8, hw, z0: 2, z1: 13, top: R[4], l: R[3], r: R[1],
    deco: (f, a, b, z) => {
      if (f === 'top') return Math.abs(b) < 0.8 ? R[3] : null;
      if (z === 3) return neon;
      if (z >= 7 && z <= 9) {
        if ((a + 40) % 5 < 1) return R[2];                                  // window mullions
        return lit ? { col: z === 7 ? WL[1] : WL[2], glow: true } : (z === 7 ? BODY.teal[3] : BODY.teal[4]);
      }
      if (z === 2) return R[0];
      return null;
    },
  });
  const lamp = (a, z, col) => { const [x, y] = view(...rot(a, 0), z); (lit ? c.glow : c.set).call(c, x, y, col); (lit ? c.glow : c.set).call(c, x - 1, y, col); };
  if (car === 0) lamp(8, 6, [242, 240, 255]);
  if (car === 2) lamp(-8, 6, [255, 42, 58]);
  c.outline();
  if (lit && car === 0) { const [x, y] = view(...rot(9, 0), 6); for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-2, 0], [2, 1]]) c.glow(x + dx, y + dy, [242, 240, 255], 60); }
  c.flush(g, fx, fy, eg);
}
