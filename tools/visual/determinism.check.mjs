// The render must give the same pixels for the same input, or no golden can mean anything. Run by tools/visual/run.mjs
// (a browser is needed, so it is not a *.test.mjs file and `npm test` does not run it).
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { openRenderer, readJson } from '../render/render.mjs';
import { ROOT, SIZE } from './run.mjs';

test('rendering the same snapshot twice gives identical bytes, in one browser and in a fresh one', async () => {
  const snapshot = readJson(path.join(ROOT, 'fixtures/engine/citydemo.json'));
  const opts = { zoom: 1, t: 20, seed: 1 };
  const a = await openRenderer({ size: SIZE });
  let first, second;
  try { first = await a.render(snapshot, opts); second = await a.render(snapshot, opts); } finally { await a.close(); }
  assert.ok(first.equals(second), 'two renders in one browser differ');
  const b = await openRenderer({ size: SIZE });
  let third;
  try { third = await b.render(snapshot, opts); } finally { await b.close(); }
  assert.ok(first.equals(third), 'a render in a fresh browser differs');
});

test('a different seed or zoom changes the picture (the check above is not vacuous)', async () => {
  const snapshot = readJson(path.join(ROOT, 'fixtures/engine/citydemo.json'));
  const r = await openRenderer({ size: SIZE });
  try {
    const a = await r.render(snapshot, { zoom: 1, t: 20, seed: 1 });
    const b = await r.render(snapshot, { zoom: 2, t: 20, seed: 1 });
    assert.ok(!a.equals(b));
  } finally { await r.close(); }
});
