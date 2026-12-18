// Island files: the schema (islands/schema.js), the check `npm run check` runs (tools/islands.mjs islandProblems) and the
// scaffold `npm run new -- island <handle> [--github <login>]` (newIsland). Fake handles in the temp folders.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateIsland, islandsInput, NAME_MAX } from '../../islands/schema.js';
import { islandProblems, newIsland, islandFiles, ROOT } from '../islands.mjs';

const WORLDS = ['agentville.base', 'agentville.dusk', 'agentville.fantasy'];
const errs = (data, opts) => validateIsland(data, { worlds: WORLDS, ...opts }).errors;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'islands-'));
const CO = '* @someone\n';

test('the committed island files are valid and each has its CODEOWNERS line', async () => {
  assert.deepEqual(islandFiles(ROOT), ['don.json', 'matt.json', 'qin.json']);
  assert.deepEqual(await islandProblems(ROOT), []);
});

test('schema: the smallest file is { v, handle }; v may be left out; every field is checked', () => {
  assert.deepEqual(errs({ v: 1, handle: 'ana' }, { file: 'ana.json' }), []);
  assert.deepEqual(errs({ handle: 'ana-2' }), []);
  assert.deepEqual(errs({ v: 1, handle: 'ana', github: 'Ana-X', name: 'Ana Rock', world: 'agentville.dusk', decor: [] }, { file: 'islands/ana.json' }), []);
  const cases = [
    [{ v: 1, handle: 'ana', colour: 'red' }, /^colour: unknown key/],
    [{ v: 2, handle: 'ana' }, /^v: expected 1/],
    [{ v: 1 }, /^handle: expected your engineer handle/],
    [{ v: 1, handle: 'Ana' }, /^handle:/],
    [{ v: 1, handle: '-ana' }, /^handle:/],
    [{ v: 1, handle: 'a'.repeat(40) }, /^handle:/],
    [{ v: 1, handle: 'ana', github: 'ana--x' }, /^github:/],
    [{ v: 1, handle: 'ana', github: '-ana' }, /^github:/],
    [{ v: 1, handle: 'ana', name: '' }, /^name: expected a non-empty string/],
    [{ v: 1, handle: 'ana', name: 'two\nlines' }, /^name: expected one line/],
    [{ v: 1, handle: 'ana', name: 'x'.repeat(NAME_MAX + 1) }, /^name: at most 40 characters/],
    [{ v: 1, handle: 'ana', world: 'acme.nowhere' }, /^world: "acme.nowhere" is not a registered world/],
    [{ v: 1, handle: 'ana', world: 3 }, /^world: expected a world id/],
    [{ v: 1, handle: 'ana', decor: [{ kind: 'tree' }] }, /^decor: must be an empty array/],
  ];
  for (const [data, re] of cases) { const e = errs(data); assert.equal(e.length, 1, JSON.stringify(data)); assert.match(e[0], re); }
  assert.match(errs({ v: 1, handle: 'ana' }, { file: 'islands/ben.json' })[0], /the file must be named after it \(ana\.json\), not ben\.json/);
  assert.match(errs([])[0], /expected an object/);
  assert.equal([...'x'.repeat(NAME_MAX)].length, 40);
  assert.deepEqual(errs({ v: 1, handle: 'ana', name: 'x'.repeat(NAME_MAX) }), []);
  assert.deepEqual(validateIsland({ handle: 'ana', world: 'acme.any' }).errors, [], 'without a world list only the type is checked');
});

test('islandsInput: the adapter input from parsed files (bad files left out)', () => {
  assert.deepEqual(islandsInput([{ v: 1, handle: 'ana', name: 'Ana Rock', github: 'x' }, { v: 1, handle: 'ben', world: 'agentville.dusk' }, { v: 1, handle: 'cy' }, { handle: 'BAD' }], { worlds: WORLDS }),
    { ana: { name: 'Ana Rock' }, ben: { world: 'agentville.dusk' }, cy: {} });
});

test('check: a bad file, a missing CODEOWNERS line and a folder line after a file line are problems', async () => {
  const root = tmp();
  try {
    fs.mkdirSync(path.join(root, 'islands')); fs.mkdirSync(path.join(root, '.github'));
    fs.writeFileSync(path.join(root, 'islands/ana.json'), JSON.stringify({ v: 1, handle: 'ana', github: 'ana-x' }));
    fs.writeFileSync(path.join(root, 'islands/ben.json'), JSON.stringify({ v: 1, handle: 'bob' }));
    fs.writeFileSync(path.join(root, 'islands/cy.json'), '{ nope');
    fs.writeFileSync(path.join(root, '.github/CODEOWNERS'), '/islands/ana.json @qin2500 @matthxie\n/islands/ @qin2500 @matthxie\n');
    const p = await islandProblems(root, { worlds: WORLDS });
    assert.equal(p.length, 4, p.join('\n'));
    assert.match(p[0], /ana\.json misses @ana-x/);
    assert.match(p[1], /"\/islands\/" line must come before the line for islands\/ana\.json/);
    assert.match(p[2], /^islands\/ben\.json: handle: the file must be named after it/);
    assert.match(p[3], /^islands\/cy\.json: not valid JSON/);
    assert.deepEqual(await islandProblems(tmp(), { worlds: WORLDS }), [], 'no islands folder: nothing to check');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('scaffold: newIsland writes { v, handle, github } and its CODEOWNERS line after the folder line', async () => {
  const root = tmp();
  try {
    fs.mkdirSync(path.join(root, '.github'));
    fs.writeFileSync(path.join(root, '.github/CODEOWNERS'), CO);
    newIsland('ana', { github: 'Ana-X', root });
    newIsland('ben', { root });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'islands/ana.json'), 'utf8')), { v: 1, handle: 'ana', github: 'Ana-X' });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root, 'islands/ben.json'), 'utf8')), { v: 1, handle: 'ben' });
    assert.equal(fs.readFileSync(path.join(root, '.github/CODEOWNERS'), 'utf8'),
      `${CO}\n/islands/ @qin2500 @matthxie\n/islands/ana.json @Ana-X @qin2500 @matthxie\n/islands/ben.json @qin2500 @matthxie\n`);
    assert.deepEqual(await islandProblems(root, { worlds: WORLDS }), [], 'what it writes passes the check');
    assert.throws(() => newIsland('ana', { root }), /islands\/ana\.json already exists/);
    assert.throws(() => newIsland('Ana', { root }), /bad id "Ana"/);
    assert.throws(() => newIsland('cy', { github: 'a--b', root }), /bad GitHub login/);
    assert.throws(() => newIsland('', { root }), /missing id/);
    assert.equal(fs.existsSync(path.join(root, 'islands/cy.json')), false, 'nothing written on an error');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('the CLI: npm run new -- island needs a handle and takes --github only', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'tools/plugin.mjs'), 'new', 'island', ...a], { encoding: 'utf8', env: { ...process.env, npm_lifecycle_event: '' } });
  const none = run();
  assert.equal(none.status, 2);
  assert.match(none.stderr, /missing id \(your handle\)/);
  const bad = run('zz-test', '--extends', 'x');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /unknown option --extends/);
  assert.equal(fs.existsSync(path.join(ROOT, 'islands/zz-test.json')), false);
});
