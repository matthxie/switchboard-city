// M5 (no clock or random) and M7 (no DOM, storage or network): the forms a plain identifier match missed
// (globalThis./self./window. prefixes, crypto, a bare Date() call), and the folders the rules cover: worlds and host mods
// (M5, M7), adapters and overlays (M5, M7, from the kind table) and engine/ (M7: the engine is pure, no DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkModImports, lintAll, lintPlugin } from '../mod-lint.mjs';
import { KINDS } from '../kinds.mjs';

function tempRoot(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'modlint-purity-'));
  const all = {
    'contract/index.js': 'export const V = 1;\n',
    'engine/index.js': 'export const E = 1;\n',
    'engine/mod/public.js': 'export const API_VERSION = 1;\n',
    'worlds/acme.world/index.js': "export default { id: 'acme.world', name: 'x', version: '1.0.0', apiVersion: 1 };\n",
    ...files,
  };
  for (const [f, body] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), body);
  }
  return root;
}
function modErrors(body) {
  const root = tempRoot({ 'worlds/acme.world/hooks.js': body });
  try { return checkModImports(path.join(root, 'worlds/acme.world'), { root }).errors.map(e => `${e.rule} ${e.spec}`); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}

const HITS = [
  ['export const s = () => globalThis.localStorage.getItem("k");', 'M7 localStorage'],
  ['export const f = () => globalThis.fetch("/x");', 'M7 fetch'],
  ['export const f = () => self.fetch("/x");', 'M7 fetch'],
  ['export const f = () => globalThis?.navigator.language;', 'M7 navigator'],
  ['export const f = () => window.document.title;', 'M7 window'],
  ['export const id = () => crypto.randomUUID();', 'M5 crypto'],
  ['export const r = () => globalThis.crypto.getRandomValues(new Uint8Array(4));', 'M5 crypto'],
  ['export const r = () => self.crypto.randomUUID();', 'M5 crypto'],
  ['export const d = () => Date();', 'M5 Date('],
  ['export const d = () => globalThis.Date();', 'M5 Date('],
];
for (const [body, want] of HITS) {
  test(`mod: ${body.slice(body.indexOf('=>') + 3, -1)} is ${want}`, () => {
    assert.deepEqual(modErrors(body + '\n'), [want]);
  });
}

test('mod: property names, longer names and a constructor reference are not hits', () => {
  assert.deepEqual(modErrors([
    'const a = { fetch: 1, crypto: 2 };',
    'export const b = a.fetch + a.crypto + a.self + toDate(1) + cryptoKey + x.Date(1);',
    'export const c = Date;',
    'function toDate(n) { return n; } const cryptoKey = 1, x = { Date: n => n };',
  ].join('\n') + '\n'), []);
});

test('the kind table gives adapters and overlays M5 and M7', () => {
  for (const k of KINDS.filter(x => x.lint.contractOnly)) assert.equal(k.lint.pure, true, k.kind);
});

test('adapters and overlays: M5 and M7, in lintAll and lintPlugin', () => {
  const root = tempRoot({
    'adapters/acme/index.js': "import { V } from '../../contract/index.js';\nexport default { id: 'acme', toSnapshot: () => ({ now: Date.now(), v: V }) };\n",
    'overlays/glow/index.js': 'export default () => ({ id: "glow", draw() { return globalThis.localStorage; } });\n',
    'overlays/glow/test/x.test.mjs': 'export const t = Date.now() + document.title;\n',
  });
  try {
    const all = lintAll(root).errors.map(e => `${e.rule} ${e.file} ${e.spec}`);
    assert.deepEqual(all.sort(), ['M5 adapters/acme/index.js Date.now', 'M7 overlays/glow/index.js localStorage']);
    assert.deepEqual(lintPlugin('adapters', 'acme', root).errors.map(e => e.rule), ['M5']);
    assert.deepEqual(lintPlugin('overlays', 'glow', root).errors.map(e => e.rule), ['M7']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('engine/: M7 (no DOM, storage or network), but the engine may read its clock', () => {
  const root = tempRoot({
    'engine/core/x.js': 'export const c = () => document.createElement("canvas");\n',
    'engine/core/t.js': 'export const t = () => performance.now() + Date.now();\n',
    'engine/test/y.test.mjs': 'export const c = () => document.title;\n',
  });
  try {
    assert.deepEqual(lintAll(root).errors.map(e => `${e.rule} ${e.file} ${e.spec}`), ['M7 engine/core/x.js document']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('the package itself passes the wider rules', () => {
  assert.deepEqual(lintAll().errors, []);
});
