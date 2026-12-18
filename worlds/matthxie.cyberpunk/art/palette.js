// The neon-night palette every art module draws from (direction A). Keep art on these ramps: few colours, dark bodies,
// bright neon. ramp(c) gives 5 tones (deep shadow, shadow, base, light, highlight).
import { ramp, hex } from './px.js';

export const NEON = Object.freeze({
  magenta: hex('#ff2bd6'), cyan: hex('#00e5ff'), pink: hex('#ff2f9a'), mint: hex('#00ffc8'), lime: hex('#c6ff3d'),
  amber: hex('#ffb347'), white: hex('#f2f0ff'),
});
/** Neon accents by index (a sign, a trim): pick with v % NEON_LIST.length or from the style accent. */
export const NEON_LIST = Object.freeze([NEON.magenta, NEON.cyan, NEON.pink, NEON.mint, NEON.lime, NEON.amber]);

export const BODY = Object.freeze({
  concrete: ramp('#3a3650'),   // walls of the blocks
  slate: ramp('#2a2540'),      // dark facades
  steel: ramp('#4a5068'),      // frames, rails, antennas
  glass: ramp('#1c2c4a'),      // unlit window glass (day: a cool reflection)
  teal: ramp('#16405a'),       // accent facade
  plum: ramp('#3a2466'),       // accent facade
  asphalt: ramp('#24212f'),
  hull: ramp('#2f3448'),       // barges, the train
});
/** Lit window colours at night (warm and cool offices), 3 tones each: frame, pane, hot spot. */
export const WINDOW_LIT = Object.freeze([
  [hex('#8a5a2a'), hex('#ffc86a'), hex('#fff0c0')],
  [hex('#2a5a7a'), hex('#7ad8ff'), hex('#d8f6ff')],
  [hex('#7a2a6a'), hex('#ff8ae8'), hex('#ffe0f8')],
]);
export default { NEON, NEON_LIST, BODY, WINDOW_LIT };
