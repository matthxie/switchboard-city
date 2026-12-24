// What the village needs to draw must not depend on a request that is made late, once and without a limit: a page left
// open over an update, a restarted server or a machine waking up then keeps a village without its pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { useClassicArt, loadClassicArt } from '../art/raster.js';
import { createActorArt, loadSheet } from '../actor-art.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const code = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

test('the village and its worlds bring all their code with them: no import() anywhere they reach', () => {
  const seen = new Set(), late = [];
  const visit = file => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = code(readFileSync(file, 'utf8'));
    if (/\bimport\s*\(/.test(src)) late.push(relative(root, file));
    for (const m of src.matchAll(/\b(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) visit(resolve(dirname(file), m[1]));
  };
  visit(resolve(root, 'index.js'));
  assert.ok(seen.size > 100, `walked ${seen.size} files`);
  assert.ok(seen.has(resolve(root, 'render/art-classic/iso.js')), 'the building art is among them');
  assert.deepEqual(late, []);
});

test('the building art is there as soon as it is asked for', async () => {
  useClassicArt(null);
  let art = null;
  loadClassicArt().then(a => { art = a; });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(typeof art?.isoBuilding, 'function');
  assert.equal(typeof art.createPropArt, 'function');
  useClassicArt(null);
});

/** An Image that ends as `plan` says, one entry per try ('ok', 'fail' or 'hang'); records what was asked and given up. */
function images(plan) {
  const log = [];
  return { log, make: () => ({
    set src(v) {
      if (!v) { log.push('given up'); return; }
      const how = plan[log.filter(x => x === v).length] ?? plan.at(-1);
      log.push(v);
      if (how === 'ok') queueMicrotask(() => this.onload());
      if (how === 'fail') queueMicrotask(() => this.onerror());
    } }) };
}
/** Timers that fire when the test says so, in order of time. */
function clock() {
  let now = 0, n = 0; const due = new Map();
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  return {
    setTimeout: (f, ms) => { due.set(++n, { at: now + ms, f }); return n; },
    clearTimeout: id => { due.delete(id); },
    async run(ms) {
      const end = now + ms;
      for (await flush(); ;) {
        const next = [...due].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        now = next[1].at; due.delete(next[0]); next[1].f(); await flush();
      }
      now = end;
    },
    get waiting() { return due.size; },
  };
}

test('a sheet that fails is asked for again, further apart each time, then given up', async () => {
  const c = clock(), im = images(['fail']);
  let end = null;
  loadSheet('a.png', { image: im.make, ...c }).then(() => { end = 'ok'; }, e => { end = e.message; });
  await c.run(999); assert.equal(im.log.filter(x => x === 'a.png').length, 1);
  await c.run(1); assert.equal(im.log.filter(x => x === 'a.png').length, 2);
  await c.run(3999); assert.equal(im.log.filter(x => x === 'a.png').length, 2);
  await c.run(1); assert.equal(im.log.filter(x => x === 'a.png').length, 3);
  await c.run(60000);
  assert.equal(im.log.filter(x => x === 'a.png').length, 3);
  assert.match(end, /a\.png/);
  assert.equal(c.waiting, 0);
});

test('a sheet that is never answered is let go after ten seconds, so it frees its connection, and asked for again', async () => {
  const c = clock(), im = images(['hang', 'ok']);
  let end = null;
  loadSheet('a.png', { image: im.make, ...c }).then(() => { end = 'ok'; }, e => { end = e.message; });
  await c.run(9999); assert.deepEqual(im.log, ['a.png']);
  await c.run(1); assert.deepEqual(im.log, ['a.png', 'given up']);
  await c.run(1000); assert.deepEqual(im.log, ['a.png', 'given up', 'a.png']);
  assert.equal(end, 'ok');
  assert.equal(c.waiting, 0);
});

test('one missing sheet does not keep the others from showing', async () => {
  const art = createActorArt({ mod: null, folk: 'ninja', store: { get: (k, d) => d, set() {} }, base: '',
    loadImage: src => (src.includes('OldMan') ? Promise.reject(new Error('gone')) : Promise.resolve({ src })) });
  await art.load();
  assert.equal(art.ready, true);
});
