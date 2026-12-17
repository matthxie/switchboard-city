// tools/kinds.mjs, tools/plugins/core.mjs and tools/plugin.mjs: new, check and list for every kind. Temp folders only;
// no browser. (The world scaffold itself: tools/test/mod-tool.test.mjs.)
import '../test-support/ensure-mods-index.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { KINDS, getKind } from '../kinds.mjs';
import { newPlugin, checkPlugin, listPlugins, checkIds } from '../plugins/core.mjs';
import { PLUGIN_AREAS as LINT_AREAS, MOD_AREAS, CONTRACT_ONLY_AREAS, lintPlugin } from '../mod-lint.mjs';
import { PLUGIN_AREAS as INDEX_AREAS } from '../plugins-index.mjs';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TOOL = path.join(PKG, 'tools/plugin.mjs');

/** A temp package root with the kind's template folder (and contract/, fixtures/ and the harness, which the copied code and its test import). */
function temp(kind) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'village-plugin-'));
  fs.cpSync(path.join(PKG, kind.folder, kind.template), path.join(root, kind.folder, kind.template), { recursive: true });
  fs.cpSync(path.join(PKG, 'contract'), path.join(root, 'contract'), { recursive: true });
  for (const d of ['fixtures', 'tools/test-support']) fs.cpSync(path.join(PKG, d), path.join(root, d), { recursive: true });
  return root;
}

test('the kind table: every kind is complete, and the index and the lint read their folders from it', () => {
  for (const k of KINDS) {
    for (const f of ['kind', 'folder', 'entry', 'index', 'template', 'templateId', 'lint', 'picture', 'tests']) assert.ok(k[f] != null, `${k.kind}.${f}`);
    for (const f of ['validate', 'previewPlan']) assert.equal(typeof k[f], 'function', `${k.kind}.${f}`);
    assert.ok(fs.existsSync(path.join(PKG, k.folder, k.template)), `${k.folder}/${k.template}`);
  }
  assert.deepEqual(INDEX_AREAS, ['worlds', 'adapters', 'overlays']);
  assert.deepEqual(LINT_AREAS, INDEX_AREAS);
  assert.deepEqual(MOD_AREAS, ['worlds']);
  assert.deepEqual(CONTRACT_ONLY_AREAS, ['adapters', 'overlays']);
  assert.equal(getKind('adapters'), getKind('adapter'));
  assert.throws(() => getKind('skin'), /unknown kind "skin"; kinds: world, adapter, overlay/);
});

for (const name of ['adapter', 'overlay']) {
  test(`new ${name}: copies the template, writes the id, regenerates the index, refuses repeats and bad ids`, async () => {
    const kind = getKind(name), root = temp(kind);
    try {
      const dest = await newPlugin(name, 'my-product', { root });
      assert.equal(dest, path.join(root, kind.folder, 'my-product'));
      assert.match(fs.readFileSync(path.join(dest, 'index.js'), 'utf8'), /id: 'my-product'/);
      for (const f of ['README.md', 'index.js']) assert.ok(!fs.readFileSync(path.join(dest, f), 'utf8').includes('__ID__'), f);
      assert.match(fs.readFileSync(path.join(root, kind.folder, 'index.js'), 'utf8'), /"my-product"/);
      await assert.rejects(newPlugin(name, 'my-product', { root }), /already exists\. Pick another id/);
      await assert.rejects(newPlugin(name, 'Bad_Id', { root }), /bad id "Bad_Id"\. Use lower-case/);
      await assert.rejects(newPlugin(name, '', { root }), /missing id\. Run: npm run new -- /);
      await assert.rejects(newPlugin(name, 'x', { root, extends: 'agentville.base' }), new RegExp(`a ${name} takes no --extends`));
      assert.ok(!fs.existsSync(path.join(root, kind.folder, 'Bad_Id')));
      const r = await checkPlugin(name, 'my-product', { root });
      assert.deepEqual(r.problems, []);
      assert.ok(r.tests.files.length >= 1, 'the template ships a test');
      assert.deepEqual(lintPlugin(kind.folder, 'my-product', root).errors, []);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  });
}

test('check finds a broken plugin: wrong id, a boundary break, a missing sample, a missing folder', async () => {
  const kind = getKind('adapter'), root = temp(kind);
  try {
    const dest = await newPlugin('adapter', 'broken', { root });
    fs.rmSync(path.join(dest, 'fixtures'), { recursive: true });
    fs.writeFileSync(path.join(dest, 'index.js'), fs.readFileSync(path.join(dest, 'index.js'), 'utf8')
      .replace("id: 'broken'", "id: 'other'").replace("from '../../contract/index.js'", "from '../../contract/upgrade.js'"));
    const r = await checkPlugin('adapter', 'broken', { root, tests: false });
    assert.equal(r.ok, false);
    const text = r.problems.join('\n');
    assert.match(text, /id is "other": set id: 'broken'/);
    assert.match(text, /no sample input: add adapters\/broken\/fixtures/);
    assert.match(text, /boundary L3: adapters\/broken\/index\.js/);
    const none = await checkPlugin('overlay', 'nobody', { root });
    assert.match(none.problems[0], /no overlay "nobody": there is no overlays\/nobody\/ folder/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('the templates and the shipped plugins pass check (no tests here: npm test runs them)', async () => {
  for (const k of KINDS) {
    for (const id of checkIds(k)) {
      if (k.kind === 'world' && id !== k.template) continue;   // worlds: tools/test/mod-tool.test.mjs
      const r = await checkPlugin(k.kind, id, { tests: false });
      assert.deepEqual(r.problems, [], `${k.kind} ${id}`);
    }
  }
});

test('list: every registered plugin, templates left out', () => {
  const all = listPlugins();
  assert.ok(all.some(p => p.kind === 'world' && p.id === 'agentville.dusk'));
  assert.ok(all.some(p => p.kind === 'adapter' && p.id === 'switchboard'));
  assert.ok(all.some(p => p.kind === 'overlay' && p.id === 'message-traffic'));
  assert.ok(!all.some(p => p.id.startsWith('_')));
  assert.ok(listPlugins('overlay').every(p => p.kind === 'overlay'));
});

test('the CLI: usage, an unknown kind, a bad id, and the new-adapter alias', () => {
  const run = (...a) => spawnSync(process.execPath, [TOOL, ...a], { encoding: 'utf8', env: { ...process.env, npm_lifecycle_event: '' } });
  const none = run();
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage:\n  npm run new -- <world\|adapter\|overlay> <id>/);
  assert.match(run('new', 'skin', 'x').stderr, /unknown kind "skin"/);
  assert.match(run('new', 'adapter', 'Bad_Id').stderr, /new: bad id "Bad_Id"/);
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8')).scripts;
  assert.equal(pkg['new-adapter'], 'node tools/plugin.mjs new adapter');
  assert.equal(pkg.skin, 'node tools/plugin.mjs preview world');
  assert.equal(pkg.gallery, 'node tools/plugin.mjs preview gallery');
  const list = run('list', 'adapter');
  assert.equal(list.status, 0);
  assert.match(list.stdout, /adapter\s+switchboard\s+adapters\/switchboard\//);
});
