// Compat (b): a user's saved data lives under the same store keys as in Agentville (6e6919c), so an update keeps every
// layout, camera, seed and setting. Keys are written out here on purpose: changing one is a migration, not a refactor.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SEED_KEY, SALT_KEY, PERSIST_KEY_RE, worldKey, modKey, loadWorld, saveWorld, loadSalt, emptyWorld } from '../engine/world/persist.js';
import { CITY_CAP_KEY, DEFAULT_CITY_CAP, cityCapOf } from '../engine/world/prune.js';
import { resolveMod, DEFAULT_MOD } from '../engine/mod/registry.js';
import { hash } from '../engine/core/rng.js';
import { PERSIST as persistDecl } from '../worlds/agentville.fantasy/persist.js';

const NOW = 1_794_484_800_000;
const memory = (init = {}) => {
  const m = new Map(Object.entries(init)), writes = [], reads = [];
  return { m, writes, reads, get: (k, d) => { reads.push(k); return m.has(k) ? m.get(k) : d; }, set: (k, v) => { writes.push(k); m.set(k, v); } };
};
const world = tag => ({ v: 1, seed: 3, blocks: { [tag]: { x: 1, y: 2, w: 3, h: 4 } }, lots: {} });

test('the engine layout keys: bare for the default world, .<id> for any other, .demo for demo towns', () => {
  const fantasy = resolveMod(DEFAULT_MOD);
  assert.equal(DEFAULT_MOD, 'agentville.fantasy');
  assert.equal(worldKey(fantasy), 'va.engine2.world');
  assert.equal(worldKey(fantasy, { demo: true }), 'va.engine2.world.demo');
  assert.equal(worldKey({ id: 'acme.world' }), 'va.engine2.world.acme.world');
  assert.equal(worldKey({ id: 'acme.world' }, { demo: true }), 'va.engine2.world.acme.world.demo');
  assert.equal(modKey('agentville.fantasy'), 'va.engine2.world.agentville.fantasy');
  assert.equal(modKey('agentville.base', true), 'va.engine2.world.agentville.base.demo');
});

test("the fantasy world's persist declaration is unchanged, so classic layouts still import", () => {
  assert.deepEqual({ ...persistDecl }, { key: 'va.engine2.world', demoKey: 'va.engine2.world.demo', also: ['va.engine2.world.agentville.fantasy'], import: ['va.world9', 'va.world8'] });
  assert.equal(PERSIST_KEY_RE.source, '^va\\.(engine2\\.world(\\.[a-z0-9.-]+)?|world\\d+)(\\.demo)?$');
});

test('seed and salt keys', () => {
  assert.equal(SEED_KEY, 'va.engine2.seed');
  assert.equal(SALT_KEY, 'va.engine2.salt');
  const s = memory();
  loadWorld(s, { mod: resolveMod(DEFAULT_MOD), now: NOW });
  assert.equal(s.m.get('va.engine2.seed'), hash(`va.engine2:${NOW}`), 'the first seed is hash("va.engine2:<now>")');
  const salt = loadSalt(s);
  assert.match(salt, /^[0-9a-f]{32}$/);
  assert.equal(s.m.get('va.engine2.salt'), salt);
  assert.equal(loadSalt(s), salt, 'stored once');
  const seeded = memory({ 'va.engine2.seed': 12345 });
  assert.equal(loadWorld(seeded, { mod: { id: 'acme.world' }, now: NOW }).seed, 12345, 'an existing seed is kept');
});

test('the city cap key and its default', () => {
  assert.equal(CITY_CAP_KEY, 'va.cityCap');
  assert.equal(DEFAULT_CITY_CAP, 40);
  assert.equal(cityCapOf(memory()), 40);
  assert.equal(cityCapOf(memory({ 'va.cityCap': 25 })), 25);
  assert.equal(cityCapOf(memory({ 'va.cityCap': 0 })), null, '0 means no cap');
});

test('saving and loading touch only the documented keys; classic keys are read-only', () => {
  const fantasy = resolveMod(DEFAULT_MOD);
  const s = memory({ 'va.world9': { blocks: { old: { x: 0, y: 0, w: 5, h: 5 } }, lots: {} } });
  const loaded = loadWorld(s, { mod: fantasy, now: NOW });
  assert.ok(loaded.blocks.old, 'a classic va.world9 layout is imported');
  saveWorld(s, world('a'), { mod: fantasy });
  saveWorld(s, world('b'), { mod: fantasy, demo: true });
  saveWorld(s, world('c'), { mod: { id: 'acme.world' } });
  assert.deepEqual([...new Set(s.writes)].sort(), ['va.engine2.seed', 'va.engine2.world', 'va.engine2.world.acme.world', 'va.engine2.world.demo']);
  assert.ok(emptyWorld(1));
});

// host/village.js builds the camera key and reads the city cap and salt itself; this guards the exact lines.
test('host/village.js keeps the camera keys, the salt and the city cap read', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../host/village.js', import.meta.url)), 'utf8');
  assert.ok(src.includes("const CAM_KEY = mod.id === DEFAULT_MOD ? 'va.cam.e2' : `va.cam.e2.${mod.id}`;"), 'va.cam.e2 (default world) and va.cam.e2.<id> (others)');
  assert.ok(src.includes('loadSalt(store)') && src.includes('cityCapOf(store)'));
  assert.ok(src.includes('store.get(CAM_KEY, null)') && src.includes('store.set(CAM_KEY'), 'the camera is read and written under CAM_KEY');
});

test("the camera is stored by the host's camera controller as { v: 2, x, y, z }", async () => {
  const { createCameraCtl } = await import('../host/camera-ctl.js');
  const s = memory();
  const cam = createCameraCtl({ vp: () => ({ w: 800, h: 600 }), store: s, key: 'va.cam.e2', now: () => 0 });
  cam.set({ v: 2, x: 4, y: 5, z: 1 });
  assert.deepEqual(cam.get(), { v: 2, x: 4, y: 5, z: 1 });
});
