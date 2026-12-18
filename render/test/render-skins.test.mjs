// Skins in the renderer (docs/skins.md): a project whose snapshot names another world paints its ground from that
// world's skin; the rest of the map from the page world's skin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveMod } from '../../engine/index.js';
import { createGround } from '../ground.js';
import { createLighting, veilColor, VEIL_RGB } from '../lighting.js';

test('render ground: a project with its own world paints its flat tiles from that skin; the rest from the page skin', () => {
  const fantasy = resolveMod('agentville.fantasy'), dusk = resolveMod('agentville.dusk');
  const LAWN = fantasy.terrain.byName.lawn, W = 8, H = 4;
  const grid = { ox: 0, oy: 0, w: W, h: H, version: 1, ground: new Uint8Array(W * H).fill(LAWN), terrain: new Uint8Array(W * H).fill(3), road: new Uint8Array(W * H) };
  const style = { key: 'k', paving: null };
  const world = { grid, villages: [{ name: 'a', block: { x: 0, y: 0, w: 4, h: H }, style }, { name: 'b', block: { x: 4, y: 0, w: 4, h: H }, style, skinWorld: 'agentville.dusk' }] };
  const fills = [];
  const gfx = { poly: (pts, col) => fills.push(col) };
  createGround({ world, mod: fantasy, createCanvas: () => null }).drawChunks(gfx, { x: 4, y: 2, z: 0.25 }, { cssW: 4000, cssH: 4000 });
  assert.ok(fills.length === W * H, `painted ${fills.length} tiles`);
  assert.equal(fills.filter(c => c === fantasy.skin.terrain.lawn).length, 4 * H);
  assert.equal(fills.filter(c => c === dusk.skin.terrain.lawn).length, 4 * H);
});

test('lighting: the veil colour comes from the skin when one is given, else the classic blue', () => {
  assert.equal(veilColor(1, 0), veilColor(1, 0, VEIL_RGB));
  assert.equal(veilColor(1, 0, [20, 16, 48]), 'rgba(20,16,48,0.600)');
  assert.equal(resolveMod('agentville.fantasy').skin.light.veil, '#0e1232', 'the fantasy skin keeps the classic veil');
  assert.equal(typeof createLighting({ world: { objects: new Map() }, createCanvas: () => null, tint: { veil: '#141030', glow: '#ff9a5a' } }), 'object');
});

test('render ground: in the separate layout a project skin covers the land and shallows of its area; open water keeps the page sea', () => {
  const fantasy = resolveMod('agentville.fantasy'), dusk = resolveMod('agentville.dusk');
  const code = n => fantasy.terrain.classes.find(c => c.name === n).code, GRASS = code('grass'), SEA = code('sea'), DEEP = code('deep-sea');
  // x 0 and x 9: open water (the grid's first tile is open water); a: x 1..4; b: block x 5..6, area x 5..9; x 8 shallows
  const W = 10, H = 4, terrain = new Uint8Array(W * H).fill(GRASS);
  for (let y = 0; y < H; y++) { terrain[y * W] = DEEP; terrain[y * W + 8] = SEA; terrain[y * W + 9] = DEEP; }
  const grid = { ox: 0, oy: 0, w: W, h: H, version: 1, ground: new Uint8Array(W * H), terrain, road: new Uint8Array(W * H) };
  const style = { key: 'k', paving: null };
  const world = { grid, villages: [{ name: 'a', block: { x: 1, y: 0, w: 4, h: H }, area: { x: 1, y: 0, w: 4, h: H }, style },
    { name: 'b', block: { x: 5, y: 0, w: 2, h: H }, area: { x: 5, y: 0, w: 5, h: H }, style, skinWorld: 'agentville.dusk' }] };
  const fills = [];
  createGround({ world, mod: fantasy, createCanvas: () => null }).drawChunks({ poly: (pts, col) => fills.push(col) }, { x: 5, y: 2, z: 0.25 }, { cssW: 4000, cssH: 4000 });
  assert.equal(fills.filter(c => c === dusk.skin.classes.grass).length, 3 * H, 'block and the land past it: dusk');
  assert.equal(fills.filter(c => c === fantasy.skin.classes.grass).length, 4 * H, 'the other project: fantasy');
  assert.equal(fills.filter(c => c === dusk.skin.classes.sea).length, H, 'its shallows: dusk');
  assert.equal(fills.filter(c => c === fantasy.skin.classes['deep-sea']).length, 2 * H, 'the open water: the page sea');
});

test('skin-tint: style colours taken out of the tints and mixed back return; pixels mix like the skin', async () => {
  const { tintHex, untintStyle, tintCanvas, tintColour, tintTag } = await import('../skin-tint.js');
  const { mixHex } = await import('../../engine/mod/kit/skin.js');
  const tints = [{ toward: '#3a3466', amount: 0.4 }];
  assert.equal(tintHex('#a05030', tints), mixHex('#a05030', '#3a3466', 0.4), 'the same mix as the skin');
  const st = { roof: { base: mixHex('#a05030', '#3a3466', 0.4) }, n: 3, list: ['#3a3466', 'cobble'] };
  const back = untintStyle(st, tints);
  assert.equal(back.n, 3); assert.equal(back.list[1], 'cobble');
  for (const [a, b] of [[st.roof.base, back.roof.base], [st.list[0], back.list[0]]]) {
    const d = tintHex(b, tints);
    for (const s of [1, 3, 5]) assert.ok(Math.abs(parseInt(d.slice(s, s + 2), 16) - parseInt(a.slice(s, s + 2), 16)) <= 1, `${a} round trip ${d}`);
  }
  assert.equal(untintStyle(st, []), st, 'no tints: the same object');
  assert.equal(tintColour('rgba(236,222,186,0.92)', [{ toward: '#000000', amount: 0.5 }]), 'rgba(118,111,93,0.92)');
  assert.equal(tintTag([]), ''); assert.ok(tintTag(tints).length > 0);
  const data = new Uint8ClampedArray([200, 100, 50, 255, 9, 9, 9, 0]);
  const g = { getImageData: () => ({ data }), putImageData: () => {} };
  assert.equal(tintCanvas({ width: 2, height: 1, getContext: () => g }, [{ toward: '#000000', amount: 0.5 }]), true);
  assert.deepEqual([...data], [100, 50, 25, 255, 9, 9, 9, 0], 'opaque pixels mix, clear ones stay');
});
