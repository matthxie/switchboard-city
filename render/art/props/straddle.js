// Engine prop art: straddle (a straddle carrier: a tall four-legged frame with the driver's cab on top, carrying a
// freight container slung between its legs; an actor's sprite, one per heading). p: { v heading 0..3 (engine facing:
// 0 +x, 1 +y, 2 -x, 3 -y) }. Foot = the carrier's centre on the ground.
import { ramp, rgbOf } from './_yard-kit.js';
import { Surf, drawRig } from './_rig-kit.js';

export const name = 'straddle';
export const frames = 1;
const FRAME = ramp('#e0c056'), DARK = ramp('#34323a'), BOX = ramp('#3f6e9e'), CAB = ramp('#ece8de'), GLASS = rgbOf('#5a74a8');
export function extent() { return [-26, -40, 26, 14]; }

export function draw(g, p, fx, fy) {
  const v = Math.abs(p && p.v | 0) & 3, s = new Surf(extent());
  const legs = [[-9, -6], [9, -6], [-9, 6], [9, 6]].map(([a, b]) => [[a - 1, b - 1, a + 1, b + 1, 1, 24], FRAME]);
  const wheels = [[-9, -6], [9, -6], [-9, 6], [9, 6]].map(([a, b]) => [[a - 2, b - 1.5, a + 2, b + 1.5, 0, 2], DARK]);
  drawRig(s, v, [
    ...wheels, ...legs,
    [[-7, -4, 7, 4, 6, 15], BOX, (f, x, y, b) => (f === 'l' && (x & 1) ? BOX[1] : b)],
    [[-10, -7, 10, -5, 22, 25], FRAME], [[-10, 5, 10, 7, 22, 25], FRAME],
    [[5, -4, 10, 4, 25, 31], CAB, (f, x, y, b) => (f !== 't' && y % 3 === 0 ? GLASS : b)],
  ]);
  s.outline();
  s.blit(g, fx, fy);
}
