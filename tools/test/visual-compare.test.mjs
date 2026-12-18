// tools/visual/run.mjs without a browser: the image comparison, the scene list and the committed goldens.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { comparePng, scenes, ZOOMS, SIZE, goldenDir, ROOT } from '../visual/run.mjs';
import { parseSize } from '../render/render.mjs';
import { parseArgs } from '../render/cli.mjs';

const { PNG } = createRequire(import.meta.url)('pngjs');
const solid = (w, h, rgba) => { const p = new PNG({ width: w, height: h }); for (let i = 0; i < w * h; i++) p.data.set(rgba, i * 4); return p; };
const bytes = p => PNG.sync.write(p);

test('comparePng: equal images differ by 0 pixels, a changed block by its pixel count, other sizes by Infinity', () => {
  const a = solid(20, 10, [10, 120, 30, 255]);
  assert.equal(comparePng(bytes(a), bytes(a)).pixels, 0);
  const b = solid(20, 10, [10, 120, 30, 255]);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) b.data.set([250, 0, 0, 255], (y * 20 + x) * 4);
  const r = comparePng(bytes(b), bytes(a));
  assert.equal(r.pixels, 6);
  assert.ok(r.diff.length > 0);
  assert.equal(comparePng(bytes(solid(5, 5, [0, 0, 0, 255])), bytes(a)).pixels, Infinity);
});

test('scenes: the five fixtures, and the Switchboard roster only when its file exists', () => {
  const names = scenes().map(s => s.name);
  assert.deepEqual(names.slice(0, 5), ['busy', 'citydemo', 'harbour-6', 'six-styles', 'two-skins']);
  assert.equal(names.includes('switchboard-roster'), fs.existsSync(path.join(ROOT, 'adapters/switchboard/fixtures/fake-roster.json')));
  for (const s of scenes()) assert.ok(fs.existsSync(s.file), s.file);
  assert.deepEqual(ZOOMS.map(z => z.zoom), [0.25, 1]);
});

test('goldens for this platform (when it has a folder) cover every scene and zoom at the render size', () => {
  const dir = goldenDir();
  if (!fs.existsSync(dir)) return;
  for (const s of scenes()) for (const z of ZOOMS) {
    const f = path.join(dir, `${s.name}-${z.name}.png`);
    assert.ok(fs.existsSync(f), `missing golden ${path.relative(ROOT, f)}: npm run goldens:update`);
    const png = PNG.sync.read(fs.readFileSync(f));
    assert.deepEqual([png.width, png.height], [SIZE.w, SIZE.h], f);
    assert.ok(fs.statSync(f).size < 1_000_000, `${f} is over 1 MB`);
  }
});

test('render CLI arguments: defaults, checks and errors', () => {
  assert.deepEqual(parseSize('640x480'), { w: 640, h: 480 });
  assert.throws(() => parseSize('big'), /--size/);
  const a = parseArgs(['in.json', 'out.png', '--zoom', '0.5', '--world', 'x.y', '--size', '300x200', '--seed', '4']);
  assert.deepEqual([a.input, a.out, a.zoom, a.world, a.seed, a.t, a.size], ['in.json', 'out.png', 0.5, 'x.y', 4, 20, { w: 300, h: 200 }]);
  assert.throws(() => parseArgs(['in.json']), /usage/);
  assert.throws(() => parseArgs(['a', 'b', '--zoom', '0.3']), /--zoom/);
  for (const z of [0.0625, 0.25, 0.5, 1, 2, 3, 6]) assert.equal(parseArgs(['a', 'b', '--zoom', String(z)]).zoom, z);
  assert.throws(() => parseArgs(['a', 'b', '--nope', '1']), /unknown option/);
  assert.throws(() => parseArgs(['a', 'b', '--t']), /needs a value/);
});
