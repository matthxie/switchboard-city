import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGalleryArgs, galleryFile, galleryPage } from '../skin/lib.mjs';

test('parseGalleryArgs: default zoom 0.5, option, errors', () => {
  assert.deepEqual(parseGalleryArgs([]), { zoom: 0.5 });
  assert.deepEqual(parseGalleryArgs(['--zoom', '0.25']), { zoom: 0.25 });
  assert.throws(() => parseGalleryArgs(['x']), /usage/);
  assert.throws(() => parseGalleryArgs(['--zoom', '7']), /--zoom must be one of/);
});

test('galleryFile: one folder per world', () => {
  assert.equal(galleryFile('agentville.base', 'busy', 0.25), 'img/agentville.base/busy-0.25.png');
});

test('galleryPage: a row per world, a column per fixture, one image per cell', () => {
  const worlds = ['w.one', 'w.two', 'w.three'], fixtures = ['busy', 'harbour-6'];
  const html = galleryPage({ worlds, fixtures, zoom: 0.5, cell: (w, f) => galleryFile(w, f, 0.5) });
  assert.equal((html.match(/<tr>/g) || []).length, 1 + worlds.length);
  assert.equal((html.match(/<img /g) || []).length, worlds.length * fixtures.length);
  for (const w of worlds) assert.ok(html.includes(`<th scope="row">${w}</th>`));
  for (const f of fixtures) assert.ok(html.includes(`<th>${f}</th>`));
  assert.ok(html.includes('src="img/w.two/harbour-6-0.5.png"'));
  assert.ok(html.includes('<code>w.three</code> busy'));
});

test('galleryPage: a missing cell stays empty', () => {
  const html = galleryPage({ worlds: ['a'], fixtures: ['x'], zoom: 1, cell: () => null });
  assert.equal((html.match(/<img /g) || []).length, 0);
});

test('galleryPage: failed renders are listed', () => {
  const html = galleryPage({ worlds: ['a'], fixtures: ['x'], zoom: 1, cell: () => null, failures: [{ world: 'a', fixture: 'x', error: 'not settled' }] });
  assert.match(html, /Render failures/);
  assert.match(html, /<code>a<\/code> x: not settled/);
});
