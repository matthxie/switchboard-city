// tools/plugins-index.mjs (worlds/, adapters/, overlays/ indexes) and the tools/mods-index.mjs compat names over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listPluginDirs, renderIndex, writeIndexes, staleIndexes, PLUGIN_AREAS } from '../plugins-index.mjs';
import { indexProblems } from '../check.mjs';
import { listModDirs, renderModsIndex, writeModsIndex } from '../mods-index.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function fixture(area, names) {
  const root = mkdtempSync(join(tmpdir(), 'plugins-index-'));
  mkdirSync(join(root, area));
  for (const n of names) { mkdirSync(join(root, area, n)); writeFileSync(join(root, area, n, 'index.js'), 'export default {};\n'); }
  return root;
}

test('the real worlds index is valid, deterministic and ordered', async () => {
  const text = renderIndex(REPO, 'worlds');
  assert.equal(renderIndex(REPO, 'worlds'), text);
  assert.match(text, /GENERATED/);
  const dirs = listPluginDirs(REPO, 'worlds');
  assert.ok(dirs.indexOf('agentville.base') < dirs.indexOf('agentville.fantasy'));
  assert.ok(!dirs.some(d => d.startsWith('_')));
  assert.deepEqual(dirs, [...dirs].sort());
  assert.equal(readFileSync(join(REPO, 'worlds/index.js'), 'utf8'), text);
  const worlds = (await import('../../worlds/index.js')).default;
  const ids = worlds.map(m => m.id);
  assert.deepEqual(ids, [...ids].sort());
  for (const id of ['agentville.base', 'agentville.fantasy', 'agentville.dusk']) assert.ok(ids.includes(id), id);
});

test('the indexes are committed (not gitignored), so an install without scripts has them', () => {
  for (const area of PLUGIN_AREAS) {
    assert.doesNotMatch(readFileSync(join(REPO, '.gitignore'), 'utf8'), new RegExp(`^/${area}/index\\.js$`, 'm'));
    const ignored = spawnSync('git', ['check-ignore', '-q', '--', `${area}/index.js`], { cwd: REPO });
    if (ignored.status === 0 || ignored.status === 1) assert.equal(ignored.status, 1, `${area}/index.js is gitignored`);
  }
});

test('the committed indexes are what tools/plugins-index.mjs writes', () => {
  assert.deepEqual(staleIndexes(REPO), [], 'run `npm run plugins` and commit the indexes');
});

test('staleIndexes names a missing or different index; check says to run npm run plugins', () => {
  const root = fixture('worlds', ['b.mod', 'a.mod']);
  try {
    mkdirSync(join(root, 'overlays'));
    assert.deepEqual(staleIndexes(root), ['worlds', 'overlays']);
    assert.match(indexProblems(root).join('\n'), /worlds\/index\.js[^\n]*npm run plugins/);
    writeIndexes(root);
    assert.deepEqual(staleIndexes(root), []);
    assert.deepEqual(indexProblems(root), []);
    writeFileSync(join(root, 'worlds/index.js'), readFileSync(join(root, 'worlds/index.js'), 'utf8') + '// hand edit\n');
    assert.deepEqual(staleIndexes(root), ['worlds']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('skips _ and . folders, files, and folders without index.js; sorted', () => {
  const root = fixture('worlds', ['zeta', 'alpha', '_template', '.hidden', 'beta']);
  try {
    mkdirSync(join(root, 'worlds', 'empty'));
    writeFileSync(join(root, 'worlds', 'stray.js'), '');
    assert.deepEqual(listPluginDirs(root, 'worlds'), ['alpha', 'beta', 'zeta']);
    const text = renderIndex(root, 'worlds');
    assert.ok(!text.includes('_template'));
    assert.ok(text.indexOf('./alpha/') < text.indexOf('./beta/') && text.indexOf('./beta/') < text.indexOf('./zeta/'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('adapters and overlays are keyed by folder id; worlds are an array', () => {
  const root = fixture('adapters', ['switchboard', 'agentville']);
  try {
    assert.match(renderIndex(root, 'adapters'), /export default \{ "agentville": p_agentville, "switchboard": p_switchboard \};/);
    assert.match(renderIndex(root, 'overlays'), /export default \{\};/);
    assert.match(renderIndex(root, 'worlds'), /export default \[\];/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('writeIndexes reports the areas that changed, is idempotent and order-stable', () => {
  const root = fixture('worlds', ['b.mod', 'a.mod']);
  try {
    assert.deepEqual(writeIndexes(root), ['worlds']);
    const first = readFileSync(join(root, 'worlds/index.js'), 'utf8');
    assert.deepEqual(writeIndexes(root), []);
    assert.equal(readFileSync(join(root, 'worlds/index.js'), 'utf8'), first);
    assert.match(first, /export default \[p_a_mod, p_b_mod\];/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('mods-index.mjs keeps its old names over the worlds index', () => {
  assert.deepEqual(listModDirs(REPO), listPluginDirs(REPO, 'worlds'));
  assert.equal(renderModsIndex(REPO), renderIndex(REPO, 'worlds'));
  assert.equal(writeModsIndex(REPO), false);
});
