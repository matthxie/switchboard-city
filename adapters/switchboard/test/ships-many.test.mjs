import '../../../tools/test-support/ensure-mods-index.mjs';
// 16 open PRs for one engineer: every one gets a berth and a hull, on a matthxie.cyberpunk island (quay bays) and on an
// agentville.fantasy island (the jetty and its anchorage), through the same path as the app (adapter -> snapshot ->
// world -> berths). Fake handles only.
import test from 'node:test';
import assert from 'node:assert/strict';
import adapter, { MAX_SHIPS } from '../index.js';
import { makeView } from '../../../contract/index.js';
import { toWorldInput, resolveMod, venueAssignments } from '../../../engine/index.js';
import { buildWorld } from '../../../engine/world/build.js';
import { createArtKit } from '../../../render/art-kit.js';
import { viewToSource } from '../../../tools/test-support/plugin-harness.mjs';
import { JETTY_BERTHS } from '../../../worlds/agentville.fantasy/venues.js';

const NOW = 1_794_500_000_000;
const session = (e, h) => ({ engineerHandle: e, handle: h, status: 'working', lastHeartbeat: NOW - 60e3 });
const SESSIONS = [session('ava', 'ava-a'), session('ava', 'ava-b'), session('bo', 'bo-a'), session('cy', 'cy-a'), session('cy', 'cy-b')];

function islands(world, n) {
  const prs = { ava: [{ id: 5 }], bo: [], cy: Array.from({ length: n }, (_, i) => ({ id: 100 + i, state: 'open' })) };
  const input = { sessions: SESSIONS, islands: { ava: {}, bo: {}, cy: { world } }, worlds: { cy: world }, prs };
  const w = [], snap = viewToSource(adapter.toSnapshot(input, { now: NOW, islands: true, onWarning: m => w.push(m) }));
  assert.deepEqual(w, []);
  const mod = resolveMod(), { input: wi } = toWorldInput(makeView(snap, { now: NOW }), { seed: 7, features: mod.features });
  const persisted = { v: 1, seed: 7, blocks: {}, lots: {} };
  const built = buildWorld(wi, persisted, { mod, now: NOW, seed: 7 });
  const asg = venueAssignments(built, wi, mod, persisted, {});
  const mine = Object.entries(asg.prs).filter(([id]) => id.startsWith('cy#'));
  const ven = Object.values(built.venues).find(v => v.owner === 'cy');
  return { built, mod, asg, mine, ven };
}

test('MAX_SHIPS: every open PR the app reads for a person (20) can be drawn; the fantasy jetty has a berth for each', () => {
  assert.equal(MAX_SHIPS, 20);
  assert.ok(JETTY_BERTHS > MAX_SHIPS, `${JETTY_BERTHS} jetty berths`);
});

for (const world of ['matthxie.cyberpunk', 'agentville.fantasy']) {
  test(`${world}: 16 open PRs of one engineer all hold a berth of their own island, on water, inside the world`, () => {
    const { built, mine, ven } = islands(world, 16);
    assert.equal(mine.length, 16, mine.map(([id, b]) => `${id}@${b.berth}`).join(' '));
    assert.equal(new Set(mine.map(([, b]) => b.berth)).size, 16, 'one berth each');
    assert.ok(mine.every(([, b]) => b.venue === ven.id), 'at their own island');
    const g = built.grid;
    for (const [id, b] of mine) assert.ok(b.tx >= g.ox && b.ty >= g.oy && b.tx < g.ox + g.w && b.ty < g.oy + g.h, `${id} inside the grid`);
  });
}

test('matthxie.cyberpunk: 16 PRs draw 16 hulls at the quay bays', () => {
  const { built, mod, asg, ven } = islands('matthxie.cyberpunk', 16);
  assert.ok(ven.berths.every(b => /^q\d/.test(b.id)), 'quay bays');
  const kit = createArtKit({ world: built, mod, resolve: resolveMod });
  const hulls = kit.withMovers({ t: 0, actors: [], berths: asg.prs }).actors.filter(a => a.berthArt);
  assert.equal(hulls.length, 16);
});

test('agentville.fantasy: the anchorage keeps hulls off land; 6 PRs keep the berths they had before the anchorage grew', () => {
  const { built, mod, mine, ven } = islands('agentville.fantasy', 16);
  const water = new Set(mod.terrain.classes.filter(c => c.water).map(c => c.code)), g = built.grid;
  const wet = (x, y) => !g.inBounds(x, y) || water.has(g.get('terrain', x, y));
  for (const [id, b] of mine) for (let dy = 0; dy < 3; dy++) assert.ok(wet(b.tx, b.ty + dy), `${id} hull on water (${b.berth})`);
  assert.ok(ven.berths.some(b => b.id === 'jw') && ven.berths.filter(b => b.id.startsWith('ja')).length >= 15);
  const six = islands('agentville.fantasy', 6).mine.map(([, b]) => b.berth).sort();
  assert.deepEqual(six, ['ja0', 'ja1', 'ja2', 'ja3', 'ja4', 'jw']);
});
