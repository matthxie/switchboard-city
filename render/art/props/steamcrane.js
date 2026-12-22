// Engine prop art: steamcrane (an iron steam crane: a cab on a turntable with its boiler chimney and a puff of smoke, and
// a riveted lattice jib reaching east over the water). p: {}. Foot = the 1x1 footprint's north corner. anchors.hook: the
// jib tip, where the rope hangs.
import { Surf, ramp, rgbOf, V, footExtent, cyl, lattice, line, gable, windowOn, GLASS } from './_yard-kit.js';

export const name = 'steamcrane';
export const frames = 1;
const BASE = ramp('#8f897e'), CAB = ramp('#4c5a52'), ROOF = ramp('#8e3a2c'), IRON = ramp('#7a3c2e'), STACK = ramp('#2e2a32');
const SMOKE = ramp('#c9c6c0'), ROPE = rgbOf('#2a2228'), HOOK = rgbOf('#5a5660');
const TIP = [8 + 44, 9, 56];
export function extent() { return footExtent(1, 1, 0, 80, [4, 0, 52, 0]); }

export function draw(g, p, fx, fy) {
  const s = new Surf(extent());
  cyl(s, 8, 8, 7.5, 0, 4, BASE, BASE[3]);
  s.box(1.5, 2.5, 14.5, 13.5, 4, 22, CAB, (f, x, y, base) => (f === 'l' && (x & 3) === 0 ? CAB[1] : base));
  windowOn(s, 'l', 1.5, 2.5, 14.5, 13.5, 7, 12, 4, 5, GLASS, CAB[3]);
  windowOn(s, 'r', 1.5, 2.5, 14.5, 13.5, 3, 12, 3, 5, GLASS, CAB[3]);
  gable(s, 1.5, 2.5, 14.5, 13.5, 22, 27, ROOF, CAB[1]);
  // the boiler chimney at the back, with smoke drifting off it
  cyl(s, 4, 5, 2, 22, 40, STACK, STACK[2]);
  { const [x, y] = V(4, 5, 40); s.ell(x - 2, y - 5, 4, 3, SMOKE[3]); s.ell(x - 6, y - 10, 5, 3.5, SMOKE[2]); s.ell(x - 1, y - 9, 3, 2.5, SMOKE[4]); }
  // the jib: from the cab's front foot up and out east, held by a tie from the cab top; the rope and hook
  lattice(s, [13, 9, 12], TIP, 5, IRON, 3);
  line(s, [9, 8, 30], TIP, IRON[0]);
  line(s, [9, 8, 27], [9, 8, 31], IRON[1]);
  const [hx, hy] = V(...TIP);
  for (let k = 1; k < 18; k++) s.set(hx, hy + k, ROPE);
  s.rect(hx - 1, hy + 18, 3, 1, HOOK); s.set(hx + 1, hy + 19, HOOK); s.set(hx + 1, hy + 20, HOOK); s.set(hx, hy + 20, HOOK);
  s.outline();
  s.blit(g, fx, fy);
}
export const anchors = () => ({ hook: V(...TIP).map(Math.round) });
