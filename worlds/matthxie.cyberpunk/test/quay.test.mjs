// matthxie.cyberpunk moors its PR hulls at bays along the quay (art.craft.quay; engine/world/quay.js) and draws the quay
// along every bay that lies off the edge (art/port.js), a tile of water away. Decor never stands on a bay.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeView } from '../../../contract/index.js';
import { toWorldInput, resolveMod } from '../../../engine/index.js';
import { buildWorld } from '../../../engine/world/build.js';
import { venueAssignments } from '../../../engine/world/venue.js';
import { createArtKit } from '../../../render/art-kit.js';
import { ROOT, viewToSource } from '../../../tools/test-support/plugin-harness.mjs';
import { ART } from '../art/index.js';

const FX = JSON.parse(fs.readFileSync(path.join(ROOT, 'adapters/switchboard/fixtures/islands/islands-ships.json'), 'utf8'));
const key = (x, y) => `${x},${y}`;
const bayTiles = b => [0, 1, 2].map(i => (b.face & 1 ? [b.tx, b.ty + i] : [b.tx + i, b.ty]));

async function islandWorld(ships) {
  const { default: adapters } = await import('../../../adapters/index.js');
  const worlds = { cal: 'matthxie.cyberpunk' };
  const snap = viewToSource(adapters.switchboard.toSnapshot({ ...FX, prs: { ...FX.prs, cal: [] }, worlds }, { now: FX.now, islands: true, worlds }));
  snap.dock ||= { loading: [], sailed: [] };
  for (let i = 0; i < ships; i++) snap.dock.loading.push({ id: 300 + i, agentId: 'sb:cal:cal-api-pass' });
  const { input } = toWorldInput(makeView(snap, { now: snap.now }), { seed: 7, features: ['prs.loading'] });
  const mod = resolveMod(), persisted = { v: 1, seed: 7, blocks: {}, lots: {} };
  const world = buildWorld(input, persisted, { mod, now: snap.now, seed: 7 });
  return { world, mod, asg: venueAssignments(world, input, mod, persisted, {}) };
}

test('matthxie.cyberpunk: the art kit asks for quay berths at the jetty, and has no art lint', () => {
  assert.deepEqual({ ...ART.craft.quay, kinds: [...ART.craft.quay.kinds] }, { kinds: ['jetty'], reach: 12, pitch: 2, rows: 3 });
  assert.deepEqual(resolveMod('matthxie.cyberpunk').lint.map(l => l.reason), []);
});

test('matthxie.cyberpunk: the quay runs along every bay at the edge; no decor on a bay; bays follow the hulls', async () => {
  for (const n of [0, 1, 6, 20]) {
    const { world, mod, asg } = await islandWorld(n);
    const ven = Object.values(world.venues).find(v => v.kind === 'jetty' && v.owner === 'cal');
    const kit = createArtKit({ world, mod, resolve: resolveMod });
    const decor = kit.decor().filter(o => o.project === 'cal');
    const quay = new Set(decor.filter(o => o.model.endsWith('/quay')).map(o => key(o.tx, o.ty)));
    const edge = ven.berths.filter(b => b.id.startsWith('q0.'));
    assert.ok(edge.length >= 6);
    // a tile (or two) of open water between each bay and the quay it moors off
    for (const b of edge) {
      assert.ok(!quay.has(key(b.tx, b.ty - 1)), `${n} ships: ${b.id} has water between it and the quay`);
      assert.ok(quay.has(key(b.tx, b.ty - 2)) || quay.has(key(b.tx, b.ty - 3)), `${n} ships: ${b.id} moors off the quay`);
    }
    const bays = new Set(ven.berths.flatMap(b => bayTiles(b).map(t => key(...t))));
    for (const o of decor) for (let j = 0; j < o.h; j++) for (let i = 0; i < o.w; i++) assert.ok(!bays.has(key(o.tx + i, o.ty + j)), `${o.model} on a bay`);
    const drawn = kit.withMovers({ t: 0, actors: [], berths: asg.prs }).actors.filter(a => a.berthArt);
    assert.equal(drawn.length, n, 'one bay per hull');
    assert.deepEqual(drawn.map(a => a.n), Array.from({ length: n }, (_, i) => i + 1));
  }
});
