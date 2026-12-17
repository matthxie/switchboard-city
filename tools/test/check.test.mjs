// tools/check.mjs: the syntax finder and the "types" step, on the real package and on a tiny broken one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkEntries, declaredExports, declarationOf, sourceFiles, syntaxErrors, ENTRIES } from '../check.mjs';

test('declaredExports reads names, aliases, star and namespace exports; comments are ignored', () => {
  const d = declaredExports(`// export { nope } from './x.js';
export { a, b as c } from './m.js';
export * from './s.js';
export * as NS from './n.js';
export const k = 1;
export function f() {}
export { local };
`);
  assert.deepEqual(d.names.sort(), ['NS', 'a', 'c', 'f', 'k', 'local']);
  assert.deepEqual(d.star, ['./s.js']);
  assert.deepEqual(d.from.get('c'), { file: './m.js', as: 'b' });
});

test('declarationOf finds a function or const, and tells whether a JSDoc block sits right before it', () => {
  const src = '/** Doc. */\nexport function a() {}\n\nexport function b() {}\n/**\n * @param {x} y\n */\nexport const c = (y) => y;\n';
  assert.equal(declarationOf(src, 'a').doc, true);
  assert.equal(declarationOf(src, 'b').doc, false);
  assert.match(declarationOf(src, 'c').jsdoc, /@param/);
  assert.equal(declarationOf(src, 'zzz'), null);
});

test('the real package: every .js and .mjs parses and every entry passes the types step', async () => {
  const files = sourceFiles();
  assert.ok(files.length > 300);
  assert.deepEqual(await syntaxErrors(files), []);
  assert.deepEqual(await checkEntries(), []);
});

test('syntaxErrors reports a file that does not parse', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-'));
  try {
    fs.writeFileSync(path.join(dir, 'ok.mjs'), 'export const a = 1;\n');
    fs.writeFileSync(path.join(dir, 'bad.mjs'), 'export const = ;\n');
    const bad = await syntaxErrors([path.join(dir, 'ok.mjs'), path.join(dir, 'bad.mjs')]);
    assert.equal(bad.length, 1);
    assert.match(bad[0].file, /bad\.mjs$/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/** A tiny package with all five entries; `files` replace or add files. A fresh folder each time: node caches imports by path. */
async function tinyProblems(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-types-'));
  try {
    for (const [f, body] of Object.entries({ ...Object.fromEntries(ENTRIES.map(e => [e, 'export const ok = 1;\n'])),
      'host/village.js': '/**\n * @param {object} host\n * @param {object} [options]\n */\nexport function createVillage(host, options) {}\n', ...files })) {
      fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
      fs.writeFileSync(path.join(root, f), body);
    }
    return (await checkEntries(root)).join('\n');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test('the types step reports an undefined export, a lost JSDoc and an undocumented contract function', async () => {
  const problems = await tinyProblems({
    'contract/index.js': "export { documented, bare } from './fns.js';\nexport const gone = undefined;\n",
    'contract/fns.js': '/** Fine. */\nexport function documented() {}\nexport function bare() {}\n',
    'host/village.js': 'export function createVillage(host, options) {}\n',
  });
  assert.match(problems, /export "gone" is undefined/);
  assert.match(problems, /bare has no JSDoc/);
  assert.match(problems, /createVillage lost its JSDoc/);
  assert.ok(!/documented has no JSDoc/.test(problems));
});

test('the types step reports a createVillage JSDoc without @param options, and an entry that does not link', async () => {
  assert.match(await tinyProblems({ 'host/village.js': '/**\n * @param {object} host\n */\nexport function createVillage(host, options) {}\n' }), /no @param for options/);
  assert.match(await tinyProblems({ 'contract/index.js': "export { nothere } from './fns.js';\n", 'contract/fns.js': 'export const other = 1;\n' }), /contract\/index\.js: does not load/);
});
