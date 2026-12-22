// Engine prop art: lorry (a small flatbed lorry carrying a freight container; an actor's sprite, one per heading).
// p: { v heading 0..3 (engine facing: 0 +x, 1 +y, 2 -x, 3 -y) }. Foot = the vehicle's centre on the ground.
import { ramp, rgbOf, footExtent } from './_yard-kit.js';
import { Surf, drawRig, turnBox } from './_rig-kit.js';
import { V } from './_yard-kit.js';

export const name = 'lorry';
export const frames = 1;
const CAB = ramp('#3f6e9e'), CHASSIS = ramp('#2e2c34'), BOX = ramp('#b0473a'), GLASS = rgbOf('#9fc0dc'), WHEEL = rgbOf('#1c1a20');
export function extent() { return [-24, -26, 24, 14]; }

export function draw(g, p, fx, fy) {
  const v = Math.abs(p && p.v | 0) & 3, s = new Surf(extent());
  drawRig(s, v, [
    [[-11, -4, 11, 4, 2, 4], CHASSIS],
    [[5, -4, 11, 4, 4, 13], CAB, (f, x, y, b) => b],
    [[-11, -4, 4, 4, 4, 13], BOX, (f, x, y, b) => (f === 'l' && (x & 1) ? BOX[1] : b)],
  ]);
  // the windscreen on the cab's front face, wheels under the frame
  const front = turnBox(v, [10.5, -3, 11, 3, 8, 12]);
  if (v === 0 || v === 1) for (let z = 8; z < 12; z++) for (let k = 0; k <= 6; k++) {
    const [x, y] = v === 0 ? V(front[2], front[1] + k, z) : V(front[0] + k, front[3], z); s.set(x, y, GLASS);
  }
  for (const a of [-8, 7]) { const w = turnBox(v, [a, 4, a, 4, 0, 0]); const [x, y] = V(w[0], w[1], 2); s.rect(x - 1, y - 1, 3, 3, WHEEL); }
  s.outline();
  s.blit(g, fx, fy);
}
