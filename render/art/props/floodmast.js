// Engine prop art: floodmast (a tall steel mast with a head of floodlights, for a yard worked at night). p: {}. Foot = the
// 1x1 footprint's north corner; the mast stands on the tile's middle. anchors.head: the lamp head (its night pool, the
// world's lightsFor, centres below it).
import { Surf, ramp, rgbOf, V, footExtent } from './_yard-kit.js';

export const name = 'floodmast';
export const frames = 1;
const STEEL = ramp('#9aa0a8'), BASE = ramp('#8e8b84'), LAMP = rgbOf('#fff4c8'), LAMP2 = rgbOf('#ffe08a'), FRAME = rgbOf('#3a3c44');
const TOP = 64;
export function extent() { return footExtent(1, 1, 0, TOP + 6, [6, 2, 6, 1]); }

export function draw(g, p, fx, fy) {
  const s = new Surf(extent());
  s.box(5, 5, 11, 11, 0, 3, BASE);
  const [vx, vy] = V(8, 8);
  for (let z = 3; z < TOP; z++) { s.set(vx - 1, vy - z, STEEL[3]); s.set(vx, vy - z, STEEL[1]); if (z % 6 === 0) { s.set(vx - 2, vy - z, STEEL[2]); s.set(vx + 1, vy - z, STEEL[0]); } }
  // the head: a frame with two rows of lamps facing south-west (toward the viewer)
  const hy = vy - TOP;
  s.rect(vx - 7, hy - 1, 14, 9, FRAME);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) s.rect(vx - 6 + c * 4 + (c > 0 ? 0 : 0), hy + r * 4, 3, 3, (r + c) & 1 ? LAMP2 : LAMP);
  s.rect(vx - 7, hy - 3, 14, 1, STEEL[2]);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = () => ({ head: [0, -TOP] });
