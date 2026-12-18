// Render memory budgets (render/memory.js): the presets, their wiring into the renderer's caches, and release(), which
// drops every cache and frees the canvases the caches own at once (a hidden WebKit page runs no GC to free them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryBudget, MEMORY_DEFAULT, MEMORY_LOW } from '../memory.js';
import { createRenderer, SPRITE_CACHE_BYTES } from '../renderer.js';
import { SpriteCache } from '../sprites.js';
import { createGroundCache } from '../ground-cache.js';
import { createMapTiles } from '../map-tiles.js';
import { createActorAtlas } from '../actor-atlas.js';

test('memoryBudget: undefined is the defaults (the ground cache keeps its own defaults); low is the low preset', () => {
  const d = memoryBudget();
  assert.deepEqual({ ...d, ground: undefined }, { ...MEMORY_DEFAULT, ground: undefined });
  assert.equal(d.ground, undefined);
  assert.equal(d.spriteMB * 1048576, SPRITE_CACHE_BYTES);
  const low = memoryBudget('low');
  for (const k of Object.keys(MEMORY_LOW)) assert.equal(low[k], MEMORY_LOW[k], k);
  assert.deepEqual(low.ground, { maxChunks: 16, maxBytes: 8 << 20 });
});

test('memoryBudget: an object overrides single fields over the defaults, or over low with preset: low; bad values keep the base', () => {
  const m = memoryBudget({ spriteMB: 24, prefetch: false });
  assert.equal(m.spriteMB, 24); assert.equal(m.prefetch, false); assert.equal(m.tileMB, MEMORY_DEFAULT.tileMB); assert.equal(m.tileStore, true);
  const l = memoryBudget({ preset: 'low', tileMB: 16, atlasPages: 0, groundMB: -1, tileStore: 'no' });
  assert.equal(l.tileMB, 16); assert.equal(l.atlasPages, MEMORY_LOW.atlasPages); assert.equal(l.groundMB, MEMORY_LOW.groundMB);
  assert.equal(l.tileStore, false); assert.equal(l.prefetch, false);
});

function spies() {
  const made = {};
  const deps = {
    createGroundCache: o => { made.ground = o; return createGroundCache(o); },
    createMapTiles: o => { made.tiles = o; return { ...createMapTiles({ ...o, createCanvas: () => null }), release() { made.tilesReleased = true; } }; },
    createActorAtlas: o => { made.atlas = o; return { ...createActorAtlas(o), release() { made.atlasReleased = true; } }; },
    createTileStore: () => { made.store = true; return null; },
    SpriteCache: class extends SpriteCache { constructor(o) { super(o); made.sprites = o; } },
  };
  const gfx = { dropLayers() { made.dropped = true; } };
  return { made, deps, gfx };
}

test('createRenderer: no memory option builds every cache at its default size, with the tile store and prefetch on', () => {
  const { made, deps, gfx } = spies();
  const r = createRenderer({ canvas: {}, gfx, mod: {}, deps });
  assert.equal(made.ground, undefined);
  assert.equal(made.sprites.maxBytes, SPRITE_CACHE_BYTES);
  assert.equal(made.tiles.maxBytes, 48 << 20);
  assert.equal(made.atlas.maxPages, 3);
  assert.equal(made.store, true);
  assert.equal(r.memory.prefetch, true);
});

test("createRenderer: memory 'low' lowers every cap, opens no tile store and never prefetches", () => {
  const { made, deps, gfx } = spies();
  const r = createRenderer({ canvas: {}, gfx, mod: {}, deps, memory: 'low' });
  assert.deepEqual(made.ground, { maxChunks: 16, maxBytes: 8 << 20 });
  assert.equal(made.sprites.maxBytes, 16 << 20);
  assert.equal(made.tiles.maxBytes, 8 << 20);
  assert.equal(made.atlas.maxPages, 2);
  assert.equal(made.store, undefined);
  assert.equal(r.wantsPrefetch(), false);
  assert.deepEqual(r.prefetchIdle(10), { built: 0, baked: 0, more: false });
});

test('renderer.release: drops the kept layers and releases the ground, tile and atlas caches and the sprite cache', () => {
  const { made, deps, gfx } = spies();
  const r = createRenderer({ canvas: {}, gfx, mod: {}, deps });
  r.release();
  assert.ok(made.dropped && made.tilesReleased && made.atlasReleased);
  assert.equal(r.stats().entries, 0);
});

test('SpriteCache.clear: no entry, no queue, no bytes; the counters stay', () => {
  const c = new SpriteCache({ maxBytes: 1000, budgetMs: 1e9 });
  c.get('a', () => ({ img: { width: 4, height: 4 }, bytes: 100 }));
  c.clear();
  assert.equal(c.stats().entries, 0); assert.equal(c.bytes, 0); assert.equal(c.stats().builds, 1);
});

test('map tiles and the actor atlas: release() empties them and sets their page canvases to 0 x 0', () => {
  const canvases = [];
  const createCanvas = (w, h) => { const c = { width: w, height: h, getContext: () => new Proxy({}, { get: () => () => {} }) }; canvases.push(c); return c; };
  const tiles = createMapTiles({ createCanvas, page: 256 });
  assert.ok(tiles.store(0, 0, 0.25, 's', { width: 256, height: 256 }));
  tiles.release();
  assert.equal(tiles.stats().tiles, 0); assert.equal(tiles.stats().pages, 0);
  assert.ok(canvases.length > 0 && canvases.every(c => c.width === 0 && c.height === 0));

  canvases.length = 0;
  const atlas = createActorAtlas({ createCanvas, size: 64 });
  assert.ok(atlas.put('k', 1, { img: { width: 8, height: 8 } }));
  atlas.release();
  assert.equal(atlas.stats().pages, 0); assert.equal(atlas.get('k', 1), null);
  assert.ok(canvases.length === 1 && canvases[0].width === 0);
});

test('ground cache: release() empties it; a bake that is not a canvas is left as it is', () => {
  const g = createGroundCache({ maxChunks: 4 });
  const img = { width: 512, height: 256 };
  g.put('a', { img, w: 512, h: 256 });
  g.release();
  assert.equal(g.stats().chunks, 0); assert.equal(g.stats().bytes, 0);
  assert.equal(img.width, 512);
});
