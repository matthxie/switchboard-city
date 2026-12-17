// tools/preview/lib.mjs (npm run preview, and its presets npm run skin and npm run gallery): the pure parts, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PNG, parsePreviewArgs, previewFiles, composeSideBySide, previewPage, galleryPage, galleryFile, listScenes, pickScenes, applied, galleryRows, GAP } from '../preview/lib.mjs';
import { chooseBase } from '../plugins/world.mjs';
import { getKind } from '../kinds.mjs';

const mods = [
  { id: 'agentville.base', extends: null },
  { id: 'agentville.fantasy', extends: 'agentville.base' },
  { id: 'acme.dusk', extends: 'agentville.fantasy' },
  { id: 'acme.solo', extends: null },
];
const parse = argv => parsePreviewArgs(argv, undefined, {});

test('parsePreviewArgs: kind and id, options, gallery, errors', () => {
  assert.deepEqual(parse(['world', 'acme.dusk']), { mode: 'plugin', kind: 'world', id: 'acme.dusk', fixtures: null, zoom: 1, base: null });
  assert.deepEqual(parse(['worlds', 'acme.dusk', '--fixtures', 'busy,harbour-6', '--zoom', '0.25', '--base', 'agentville.base']),
    { mode: 'plugin', kind: 'world', id: 'acme.dusk', fixtures: ['busy', 'harbour-6'], zoom: 0.25, base: 'agentville.base' });
  assert.deepEqual(parse(['overlay', 'message-traffic']).kind, 'overlay');
  assert.deepEqual(parse(['gallery']), { mode: 'gallery', zoom: 0.5 });
  assert.deepEqual(parse(['gallery', '--zoom', '0.25']), { mode: 'gallery', zoom: 0.25 });
  assert.throws(() => parse([]), /usage/);
  assert.throws(() => parse(['world']), /usage/);
  assert.throws(() => parse(['world', 'a', 'b']), /usage/);
  assert.throws(() => parse(['skins', 'a']), /unknown kind "skins"; kinds: world, adapter, overlay/);
  assert.throws(() => parse(['world', 'a', '--zoom', '3']), /--zoom must be one of/);
  assert.throws(() => parse(['world', 'a', '--nope', '1']), /unknown option/);
  assert.throws(() => parse(['world', 'a', '--zoom']), /needs a value/);
  assert.throws(() => parse(['gallery', '--base', 'x']), /gallery takes only --zoom/);
});

test('chooseBase (world): parent, fallback, request, unknown', () => {
  assert.equal(chooseBase('acme.dusk', mods), 'agentville.fantasy');
  assert.equal(chooseBase('agentville.fantasy', mods), 'agentville.base');
  assert.equal(chooseBase('acme.solo', mods), 'agentville.fantasy');
  assert.equal(chooseBase('agentville.base', mods), 'agentville.fantasy');
  assert.equal(chooseBase('acme.dusk', mods, 'agentville.base'), 'agentville.base');
  assert.throws(() => chooseBase('nope', mods), /known worlds: agentville.base, agentville.fantasy, acme.dusk, acme.solo/);
  assert.throws(() => chooseBase('acme.dusk', mods, 'nope'), /unknown world "nope"/);
});

test('preview plans: a world vs its parent, an overlay vs no overlay, an adapter on its own samples', async () => {
  const w = await getKind('world').previewPlan('agentville.dusk');
  assert.deepEqual(w.variant, { world: 'agentville.dusk' });
  assert.deepEqual(w.base, { label: 'agentville.fantasy', render: { world: 'agentville.fantasy' } });
  const o = await getKind('overlay').previewPlan('message-traffic');
  assert.equal(o.variant.overlays[0].id, 'message-traffic');
  assert.equal(o.variant.overlays[0].options.edges.length, 2);
  assert.deepEqual(o.base.render, {});
  assert.deepEqual(o.fixtures, ['switchboard-roster']);
  const a = await getKind('adapter').previewPlan('switchboard');
  assert.equal(a.base, null);
  assert.deepEqual(a.scenes.map(s => s.name), ['fake-roster']);
  const src = await a.scenes[0].load();
  assert.equal(src.agents.length, 9);
  assert.ok(Array.isArray(src.everyone));
});

test('gallery rows: every world and every overlay, no adapter', async () => {
  const labels = (await galleryRows()).map(r => r.label);
  for (const l of ['world agentville.base', 'world agentville.dusk', 'world agentville.fantasy', 'overlay message-traffic']) assert.ok(labels.includes(l), l);
  assert.ok(!labels.some(l => l.startsWith('adapter ')));
});

test('applied: a render that asked for overlays must report them', () => {
  assert.equal(applied({ world: 'x' }, {}), true);
  assert.equal(applied({ overlays: [{ id: 'o' }] }, {}), false);
  assert.equal(applied({ overlays: [{ id: 'o' }] }, { overlays: ['o'] }), true);
});

test('previewFiles and galleryFile: names', () => {
  assert.deepEqual(previewFiles('busy', 1), { plugin: 'busy-1.png', base: 'busy-1.base.png', diff: 'busy-1.diff.png', side: 'busy-1.side.png' });
  assert.equal(previewFiles('a/b', 0.25).side, 'a_b-0.25.side.png');
  assert.equal(galleryFile('world agentville.base', 'busy', 0.25), 'img/world_agentville.base/busy-0.25.png');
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

test('previewPage: lists each fixture with its pixel count, escapes text', () => {
  const html = previewPage({ kind: 'world', id: 'acme.dusk', base: 'agentville.fantasy', zoom: 1, results: [
    { fixture: 'busy', pixels: 1234, files: previewFiles('busy', 1) },
    { fixture: 'a<b', pixels: 0, files: previewFiles('a<b', 1) },
    { fixture: 'big', pixels: Infinity, note: 'size 1x1, golden 2x2', files: previewFiles('big', 1) },
  ] });
  assert.match(html, /1234 pixels differ/);
  assert.match(html, /0 pixels differ/);
  assert.match(html, /size differs \(size 1x1, golden 2x2\)/);
  assert.match(html, /src="busy-1\.side\.png"/);
  assert.match(html, /a&lt;b/);
  assert.equal((html.match(/<img /g) || []).length, 3);
});

test('previewPage: a failed fixture shows its error and no image; no base shows the render only', () => {
  const html = previewPage({ kind: 'world', id: 'w', base: 'b', zoom: 1, results: [{ fixture: 'stress', error: 'w: not settled', files: previewFiles('stress', 1) }] });
  assert.match(html, /render failed: w: not settled/);
  assert.equal((html.match(/<img /g) || []).length, 0);
  const solo = previewPage({ kind: 'adapter', id: 'sb', base: null, zoom: 1, results: [{ fixture: 'roster', files: previewFiles('roster', 1) }] });
  assert.match(solo, /src="roster-1\.png"/);
  assert.ok(!/pixels differ|\.side\.png/.test(solo));
});

test('galleryPage: a row per plugin, a column per fixture, one image per cell; a missing cell stays empty', () => {
  const rows = ['world w.one', 'world w.two', 'overlay o'], fixtures = ['busy', 'harbour-6'];
  const html = galleryPage({ rows, fixtures, zoom: 0.5, cell: (w, f) => galleryFile(w, f, 0.5), notes: ['Not shown: x'] });
  assert.equal((html.match(/<tr>/g) || []).length, 1 + rows.length);
  assert.equal((html.match(/<img /g) || []).length, rows.length * fixtures.length);
  for (const w of rows) assert.ok(html.includes(`<th scope="row">${w}</th>`));
  for (const f of fixtures) assert.ok(html.includes(`<th>${f}</th>`));
  assert.ok(html.includes('src="img/world_w.two/harbour-6-0.5.png"'));
  assert.match(html, /Not shown: x/);
  assert.equal((galleryPage({ rows: ['a'], fixtures: ['x'], zoom: 1, cell: () => null }).match(/<img /g) || []).length, 0);
});
