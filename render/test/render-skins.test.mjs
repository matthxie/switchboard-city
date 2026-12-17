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
