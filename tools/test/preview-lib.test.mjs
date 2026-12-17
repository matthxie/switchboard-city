import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG, parseSkinArgs, chooseBase, skinFiles, composeSideBySide, skinPage, listScenes, pickScenes, GAP } from '../skin/lib.mjs';

const mods = [
  { id: 'agentville.base', extends: null },
  { id: 'agentville.fantasy', extends: 'agentville.base' },
  { id: 'acme.dusk', extends: 'agentville.fantasy' },
  { id: 'acme.solo', extends: null },
];

test('parseSkinArgs: defaults, options and errors', () => {
  assert.deepEqual(parseSkinArgs(['acme.dusk']), { world: 'acme.dusk', fixtures: null, zoom: 1, base: null });
  assert.deepEqual(parseSkinArgs(['acme.dusk', '--fixtures', 'busy,harbour-6', '--zoom', '0.25', '--base', 'agentville.base']),
    { world: 'acme.dusk', fixtures: ['busy', 'harbour-6'], zoom: 0.25, base: 'agentville.base' });
  assert.throws(() => parseSkinArgs([]), /usage/);
  assert.throws(() => parseSkinArgs(['a', 'b']), /usage/);
  assert.throws(() => parseSkinArgs(['a', '--zoom', '3']), /--zoom must be one of/);
  assert.throws(() => parseSkinArgs(['a', '--nope', '1']), /unknown option/);
  assert.throws(() => parseSkinArgs(['a', '--zoom']), /needs a value/);
});

test('chooseBase: parent, fallback, request, unknown', () => {
  assert.equal(chooseBase('acme.dusk', mods), 'agentville.fantasy');
  assert.equal(chooseBase('agentville.fantasy', mods), 'agentville.base');
  assert.equal(chooseBase('acme.solo', mods), 'agentville.fantasy');
  assert.equal(chooseBase('agentville.base', mods), 'agentville.fantasy');
  assert.equal(chooseBase('acme.dusk', mods, 'agentville.base'), 'agentville.base');
  assert.throws(() => chooseBase('nope', mods), /known worlds: agentville.base, agentville.fantasy, acme.dusk, acme.solo/);
  assert.throws(() => chooseBase('acme.dusk', mods, 'nope'), /unknown world "nope"/);
});

test('skinFiles: names', () => {
  assert.deepEqual(skinFiles('busy', 1), { world: 'busy-1.png', base: 'busy-1.base.png', diff: 'busy-1.diff.png', side: 'busy-1.side.png' });
  assert.equal(skinFiles('a/b', 0.25).side, 'a_b-0.25.side.png');
});

test('listScenes and pickScenes: real fixtures, no layout file, unknown name fails', () => {
  const all = listScenes();
  const names = all.map(s => s.name);
  assert.ok(names.includes('busy') && names.includes('harbour-6'));
  assert.ok(!names.some(n => n.endsWith('.layout')));
  assert.equal(all.find(s => s.name === 'harbour-6').focus, 'dock');
  assert.deepEqual(pickScenes(all, ['harbour-6', 'busy']).map(s => s.name), ['harbour-6', 'busy']);
  assert.throws(() => pickScenes(all, ['nope']), /unknown fixture nope; known fixtures: /);
});

const solid = (w, h, rgba) => {
  const p = new PNG({ width: w, height: h });
  for (let i = 0; i < p.data.length; i += 4) p.data.set(rgba, i);
  return PNG.sync.write(p);
};

test('composeSideBySide: three tiny PNGs, a gap, a blank slot, deterministic', () => {
  const a = solid(3, 2, [255, 0, 0, 255]), b = solid(3, 2, [0, 255, 0, 255]);
  const out = composeSideBySide([a, b, null]);
  const img = PNG.sync.read(out);
  assert.equal(img.width, 3 * 3 + GAP * 2);
  assert.equal(img.height, 2);
  const px = x => [...img.data.subarray(x * 4, x * 4 + 4)];
  assert.deepEqual(px(0), [255, 0, 0, 255]);
  assert.deepEqual(px(3 + GAP), [0, 255, 0, 255]);
  assert.notDeepEqual(px(3), [255, 0, 0, 255]);
  assert.deepEqual(composeSideBySide([a, b, null]), out);
  assert.throws(() => composeSideBySide([a, solid(4, 2, [0, 0, 0, 255])]), /expected 3x2/);
  assert.throws(() => composeSideBySide([null]), /no image/);
});

test('skinPage: lists each fixture with its pixel count, escapes text', () => {
  const html = skinPage({ world: 'acme.dusk', base: 'agentville.fantasy', zoom: 1, results: [
    { fixture: 'busy', pixels: 1234, files: skinFiles('busy', 1) },
    { fixture: 'a<b', pixels: 0, files: skinFiles('a<b', 1) },
    { fixture: 'big', pixels: Infinity, note: 'size 1x1, golden 2x2', files: skinFiles('big', 1) },
  ] });
  assert.match(html, /1234 pixels differ/);
  assert.match(html, /0 pixels differ/);
  assert.match(html, /size differs \(size 1x1, golden 2x2\)/);
  assert.match(html, /src="busy-1\.side\.png"/);
  assert.match(html, /a&lt;b/);
  assert.equal((html.match(/<img /g) || []).length, 3);
});

test('skinPage: a failed fixture shows its error and no image', () => {
  const html = skinPage({ world: 'w', base: 'b', zoom: 1, results: [{ fixture: 'stress', error: 'w: not settled', files: skinFiles('stress', 1) }] });
  assert.match(html, /render failed: w: not settled/);
  assert.equal((html.match(/<img /g) || []).length, 0);
});
