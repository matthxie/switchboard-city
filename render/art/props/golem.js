// Engine prop art: golem (a squat, friendly stone cargo golem holding a big crate over its head, rune eyes and chest
// rune glowing arcane blue, mossy stone; an actor's sprite, one per heading). p: { v heading 0..3 (engine facing:
// 0 +x, 1 +y, 2 -x, 3 -y) }. Foot = the golem's centre on the ground.
import { Solid, ramp, rgbOf, h2 } from './oxcart.js';

export const name = 'golem';
export const frames = 1;
export function extent() { return [-24, -46, 24, 14]; }

const STONE_L = ramp('#aaa8a8'), STONE = ramp('#8d8c94'), STONE_D = ramp('#6f6c7c'), MOSS = ramp('#628a45'), WOOD = ramp('#b07a42'), EDGE = ramp('#6e452c');
const ROPE = rgbOf('#e3cd92'), RUNE = rgbOf('#59d6ff'), CORE = rgbOf('#e2fbff'), HALO = rgbOf('#2c79b4'), SOCKET = rgbOf('#262238');

export function draw(g, p, fx, fy) {
  const v = Math.abs(p && p.v | 0) & 3, s = new Solid(extent(), v);
  // stone with speckle, and moss gathering on the upward faces
  const stone = R => (a, b, z, t) => {
    const n = h2(Math.round(a / 2) + 40, Math.round(b / 2) + 40, Math.round(z / 2));
    if (t >= 3 && n % 3 === 0) return MOSS[n % 2 ? 3 : 2];
    if (n % 17 === 1) return MOSS[t > 1 ? 2 : 1];
    return n % 9 === 2 ? R[Math.max(0, t - 1)] : null;
  };
  const rock = (a, b, z, ra, rb, rz, R = STONE) => s.ball(a, b, z, ra, rb, rz, R, stone(R));
  for (const k of [-1, 1]) {
    rock(1.2, k * 5, 2.4, 4.2, 3.4, 2.6, STONE_D);            // feet
    rock(0, k * 4.5, 6, 3, 2.8, 3.6);
  }
  rock(0, 0, 9.5, 4.6, 6.2, 3.4, STONE_D);                    // hips
  rock(-0.5, 0, 15.5, 6.4, 9, 6.6);                           // torso
  for (const k of [-1, 1]) {
    rock(0, k * 9.4, 18, 3.8, 3.6, 3.8);                      // shoulders
    rock(-1.5, k * 10, 21.5, 2.6, 2.5, 3.4, STONE_D);         // upper arms
    rock(-3, k * 8.8, 25, 2.8, 2.6, 3);                       // forearms
  }
  rock(6, 0, 21, 4.2, 5, 4.3, STONE_L);                              // head, thrust well forward of the load
  // the crate, carried high on its back and held by both hands
  s.box(-11, -7.5, 1, 7.5, 25, 35, WOOD, (face, u, w, t) => {
    if (u < 0.1 || u > 0.9 || w < 0.13 || w > 0.87) return EDGE[t];
    if (face !== 't' && Math.abs(u - w) < 0.09) return EDGE[Math.min(4, t + 1)];
    return face === 't' && Math.abs(u - 0.5) < 0.07 ? ROPE : null;
  });
  for (const k of [-1, 1]) rock(-3, k * 8.6, 27, 2.2, 1.9, 2);    // hands on the crate
  // runes: eyes in a dark brow and on the chest in front, one on the back
  if (s.faces(1, 0)) {
    for (const k of [-1, 1]) {
      for (let db = 0; db < 3; db++) for (let dz = 0; dz < 3; dz++) s.dot(10.3, k * (1 + db), 20.5 + dz, dz === 2 ? SOCKET : db === 1 && dz === 1 ? CORE : dz === 0 && db !== 1 ? HALO : RUNE, 1.8);
    }
    for (let i = -4; i <= 4; i++) s.dot(10, i, 23.9, SOCKET, 1.8);
  }
  const rune = (a, bias) => {
    for (let z = 9; z <= 15; z++) s.dot(a, 0, z, z === 12 ? CORE : RUNE, bias);
    for (const k of [-1, 1]) { s.dot(a, k, 14, RUNE, bias); s.dot(a, k * 2, 13, RUNE, bias); s.dot(a, k, 10, RUNE, bias); s.dot(a, k * 2, 11, HALO, bias); s.dot(a, k, 12, HALO, bias); }
  };
  rune(s.faces(1, 0) ? 6.2 : -7.2, 2.2);
  s.finish(g, fx, fy);
}
