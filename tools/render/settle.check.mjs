// The heavy Map-zoom renders must settle, and give the same bytes every time. A browser is needed, so it is not a
// *.test.mjs file and `npm test` does not run it:  node --test tools/render/settle.check.mjs
// Each render is a fresh page (render.mjs), so the three runs share no cache. The stress scene once never settled: the
// idle prefetch of the Map ring queued sprites that only a frame would drain (host/idle-work.js); and the windmill sails,
// smoke and flags over the tiles depended on what the sprite cache still held (renderer.js entryOf).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { openRenderer, readJson } from './render.mjs';
import { PACKAGE_ROOT as ROOT } from '../static-server.mjs';

const RUNS = 3;

for (const name of ['stress', 'busy']) {
  test(`${name} at zoom 0.25 (agentville.fantasy) settles ${RUNS} times with identical bytes`, { timeout: 600_000 }, async () => {
    const snapshot = readJson(path.join(ROOT, 'fixtures/engine', `${name}.json`));
    const r = await openRenderer();
    try {
      const pngs = [];
      for (let i = 0; i < RUNS; i++) pngs.push(await r.render(snapshot, { world: 'agentville.fantasy', zoom: 0.25, t: 20 }));
      for (let i = 1; i < RUNS; i++) assert.ok(pngs[i].equals(pngs[0]), `run ${i + 1} differs from run 1`);
    } finally { await r.close(); }
  });
}
