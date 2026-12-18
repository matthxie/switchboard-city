// Boundary lint: layer rules L1-L6, E1, comments, the scanner and --host mode. Each case builds a tiny fake package.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkLayerImports, checkEngineImports, checkHostMods, checkModImports, specifiers, scanSource, stripLiterals, LAYER_GRANDFATHERED, ROOT } from '../mod-lint.mjs';

/** files: { 'engine/a.js': 'source' }. Returns the package root. */
function pkg(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'layers-'));
  const base = { 'contract/index.js': 'export const C = 1;\n', 'contract/snapshot.js': 'export const S = 1;\n', 'engine/index.js': 'export const E = 1;\n',
    'engine/mod/public.js': 'export const API_VERSION = 1;\n', 'engine/core/x.js': 'export const X = 1;\n', 'render/index.js': 'export const R = 1;\n',
    'render/inner.js': 'export const I = 1;\n', 'host/index.js': 'export const H = 1;\n', 'worlds/index.js': 'export default [];\n' };
  for (const [f, body] of Object.entries({ ...base, ...files })) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), body);
  }
  return root;
}
const rulesOf = (root, check = checkLayerImports) => check(root).errors.map(e => `${e.rule} ${e.file}`).sort();
const withPkg = (files, fn) => { const root = pkg(files); try { return fn(root); } finally { fs.rmSync(root, { recursive: true, force: true }); } };

test('the real package passes every L and E rule', () => {
  assert.deepEqual(checkLayerImports(ROOT).errors, []);
  assert.deepEqual(checkEngineImports(ROOT).errors, []);
});

test('L1: a lower layer never imports a higher one', () => {
  withPkg({ 'engine/up.js': "import { R } from '../render/index.js';", 'contract/up.js': "import { E } from '../engine/index.js';",
    'render/up.js': "import { H } from '../host/index.js';", 'host/down.js': "import { R } from '../render/index.js';\nimport { E } from '../engine/index.js';" }, root => {
    assert.deepEqual(rulesOf(root), ['L1 contract/up.js', 'L1 engine/up.js', 'L1 render/up.js']);
  });
});

test('L2: an import across layers goes to the entry file', () => {
  withPkg({ 'render/deep.js': "import { X } from '../engine/core/x.js';", 'host/deep.js': "import { S } from '../contract/snapshot.js';",
    'render/ok.js': "import { E } from '../engine/index.js';\nimport { C } from '../contract/index.js';", 'render/own.js': "import { I } from './inner.js';" }, root => {
    assert.deepEqual(rulesOf(root), ['L2 host/deep.js', 'L2 render/deep.js']);
    assert.match(checkLayerImports(root).errors[0].fix, /entry file/);
  });
});

test('L2 also covers demo/ and the root index.js', () => {
  withPkg({ 'demo/a.js': "import { X } from '../engine/core/x.js';", 'index.js': "export * from './host/index.js';\nexport { X } from './engine/core/x.js';" }, root => {
    assert.deepEqual(rulesOf(root), ['L2 demo/a.js', 'L2 index.js']);
  });
});

test('L3: adapters and overlays import only contract/index.js and their own files', () => {
  withPkg({
    'adapters/ok/index.js': "import { C } from '../../contract/index.js';\nimport { z } from './z.js';", 'adapters/ok/z.js': 'export const z = 1;',
    'adapters/bad/index.js': "import { E } from '../../engine/index.js';",
    'adapters/deep/index.js': "import { S } from '../../contract/snapshot.js';",
    'overlays/pk/index.js': "import fs from 'node:fs';",
  }, root => {
    assert.deepEqual(rulesOf(root), ['L3 adapters/bad/index.js', 'L3 adapters/deep/index.js', 'L3 overlays/pk/index.js']);
  });
});

test('L4: plugins never import each other', () => {
  withPkg({
    'adapters/a/index.js': "import { b } from '../b/index.js';", 'adapters/b/index.js': 'export const b = 1;',
    'overlays/o/index.js': "import { b } from '../../adapters/b/index.js';",
    'worlds/w.world/index.js': "import { b } from '../../adapters/b/index.js';\nexport default { id: 'w.world' };",
  }, root => {
    assert.deepEqual(rulesOf(root), ['L4 adapters/a/index.js', 'L4 overlays/o/index.js', 'L4 worlds/w.world/index.js']);
    assert.deepEqual(checkModImports(path.join(root, 'worlds/w.world'), { root }).errors.map(e => e.rule), ['L4']);
  });
});

test('L5: layers never import plugins, demo, fixtures, tools or compat', () => {
  withPkg({ 'render/p.js': "import a from '../adapters/index.js';", 'host/t.js': "import t from '../tools/x.mjs';", 'contract/f.js': "import f from '../fixtures/factories.js';",
    'engine/w.js': "import w from '../worlds/foo/index.js';" }, root => {
    assert.deepEqual(rulesOf(root), ['L5 contract/f.js', 'L5 host/t.js', 'L5 render/p.js']);
    assert.deepEqual(rulesOf(root, checkEngineImports), ['E1 engine/w.js']);
  });
});

test('E1: only engine/mod/registry.js may import worlds/index.js', () => {
  withPkg({ 'engine/mod/registry.js': "import W from '../../worlds/index.js';", 'engine/mod/other.js': "import W from '../../worlds/index.js';" }, root => {
    assert.deepEqual(rulesOf(root, checkEngineImports), ['E1 engine/mod/other.js']);
    assert.deepEqual(rulesOf(root), []);
  });
});

test('E1 covers every plugin kind of tools/kinds.mjs: the engine imports no adapter or overlay, not even an index', () => {
  withPkg({ 'engine/a.js': "import a from '../adapters/x/index.js';", 'engine/mod/registry.js': "import o from '../../overlays/index.js';" }, root => {
    assert.deepEqual(rulesOf(root, checkEngineImports), ['E1 engine/a.js', 'E1 engine/mod/registry.js']);
    assert.match(checkEngineImports(root).errors[0].fix, /The engine knows no adapter/);
  });
});

test('L6: layer files import no package and no node: module', () => {
  withPkg({ 'render/n.js': "import fs from 'node:fs';", 'host/p.js': "import x from 'lodash';", 'engine/ok.js': "import { X } from './core/x.js';" }, root => {
    assert.deepEqual(rulesOf(root), ['L6 host/p.js', 'L6 render/n.js']);
  });
});

test('test files are not linted by the L and E rules', () => {
  withPkg({ 'engine/test/a.test.mjs': "import { R } from '../../render/inner.js';\nimport t from 'node:test';", 'render/test/x.js': "import { X } from '../../engine/core/x.js';" }, root => {
    assert.deepEqual(rulesOf(root), []);
    assert.deepEqual(rulesOf(root, checkEngineImports), []);
  });
});

test('a layer exception is a named file pair and nothing else', () => {
  assert.deepEqual(Object.keys(LAYER_GRANDFATHERED), ['host/compat/dock-debug.js']);
  withPkg({ 'host/compat/dock-debug.js': "import { d } from '../../worlds/agentville.fantasy/venues.js';", 'host/compat/other.js': "import { d } from '../../worlds/agentville.fantasy/venues.js';" }, root => {
    assert.deepEqual(rulesOf(root), ['L5 host/compat/other.js']);
  });
});

test('comments never count; JSDoc import() types are allowed; strings are not code', () => {
  withPkg({ 'render/c.js': `// import { X } from '../engine/core/x.js';
/* import y from 'node:fs'; */
/** @type {import('../engine/core/x.js').T} */
export const s = "import z from 'node:fs'";
export const t = \`
import q from 'lodash';
\`;
` }, root => assert.deepEqual(rulesOf(root), []));
  assert.deepEqual(specifiers("// import a from 'a'\nimport b from 'b';\nconst c = import('c');\nimport 'd';\nexport * from 'e';"), ['b', 'c', 'd', 'e']);
  assert.deepEqual(specifiers("const re = /import x from 'q'/; const u = 'http://x'; import ok from './ok.js';"), ['./ok.js']);
});

test('the scanner keeps lengths, blanks comments and literals, and reads template ${} as code', () => {
  const src = "const a = 1; // fetch\nconst b = `x ${window.y} z`; /* document */ const c = 'navigator';\n";
  const { noComments, masked } = scanSource(src);
  assert.equal(noComments.length, src.length);
  assert.equal(masked.length, src.length);
  assert.ok(!noComments.includes('fetch') && !noComments.includes('document'));
  assert.ok(noComments.includes("'navigator'") && !masked.includes('navigator'));
  assert.ok(masked.includes('window.y'));
  assert.ok(!stripLiterals(src).includes('navigator'));
});

test('--host lints <dir>/mods/<id>/ with the M rules and the package barrel', () => {
  const host = fs.mkdtempSync(path.join(os.tmpdir(), 'hostmods-'));
  const w = (f, body) => { fs.mkdirSync(path.dirname(path.join(host, f)), { recursive: true }); fs.writeFileSync(path.join(host, f), body); };
  const idx = (id, extra = '') => `${extra}\nexport default { id: '${id}', name: 'x', version: '1.0.0', apiVersion: 1 };\n`;
  try {
    w('mods/acme.good/index.js', idx('acme.good', "import { hash } from '#agentville/mod';\nimport './own.js';")); w('mods/acme.good/own.js', 'export const a = 1;');
    w('mods/acme.bad/index.js', idx('acme.bad', "import x from '../acme.good/own.js';\nimport y from '../../src/app.js';\nconst t = Date.now();\nwindow.x = 1;"));
    w('mods/agentville.mine/index.js', idx('agentville.mine'));
    w('mods/acme.barrel/index.js', idx('acme.barrel', `import { hash } from '${path.join(ROOT, 'engine/mod/public.js')}';`.replace(/^import (.*) from '(.*)';$/, (_, a, p) => `import ${a} from '${path.relative(path.join(host, 'mods/acme.barrel'), p).split(path.sep).join('/')}';`)));
    const r = checkHostMods(host);
    const by = id => r.errors.filter(e => e.file.startsWith(`mods/${id}/`) || e.file === `mods/${id}`).map(e => e.rule).sort();
    assert.deepEqual(by('acme.good'), []);
    assert.deepEqual(by('acme.barrel'), []);
    assert.deepEqual(by('acme.bad'), ['M1', 'M3', 'M5', 'M7']);
    assert.deepEqual(by('agentville.mine'), ['M4']);
    assert.deepEqual(checkHostMods(host, { ids: ['acme.good'] }).errors, []);
    const cli = spawnSync(process.execPath, [path.join(ROOT, 'tools/mod-lint.mjs'), '--host', host], { encoding: 'utf8' });
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /fix: /);
    assert.equal(spawnSync(process.execPath, [path.join(ROOT, 'tools/mod-lint.mjs'), '--host', host, 'acme.good'], { encoding: 'utf8' }).status, 0);
    assert.equal(checkHostMods(path.join(host, 'nope')).errors[0].rule, 'M0');
  } finally { fs.rmSync(host, { recursive: true, force: true }); }
});

test("--host accepts the host's deprecated stub web/src/engine/mod/public.js, and only that file", () => {
  const host = fs.mkdtempSync(path.join(os.tmpdir(), 'hostmods-stub-'));
  const w = (f, body) => { fs.mkdirSync(path.dirname(path.join(host, f)), { recursive: true }); fs.writeFileSync(path.join(host, f), body); };
  const idx = (id, extra) => `${extra}\nexport default { id: '${id}', name: 'x', version: '1.0.0', apiVersion: 1 };\n`;
  try {
    w('web/src/engine/mod/public.js', "export * from '@matthxie/switchboard-city/mod';\n");
    w('web/src/engine/mod/registry.js', 'export const r = 1;\n');
    w('web/src/engine/index.js', 'export const e = 1;\n');
    w('mods/acme.stub/index.js', idx('acme.stub', "import { hash } from '../../web/src/engine/mod/public.js';\nimport { API_VERSION } from '../../web/src/engine/mod/public';"));
    w('mods/acme.near/index.js', idx('acme.near', "import { r } from '../../web/src/engine/mod/registry.js';\nimport { e } from '../../web/src/engine/index.js';"));
    const r = checkHostMods(host);
    const by = id => r.errors.filter(e => e.file.startsWith(`mods/${id}/`)).map(e => `${e.rule} ${e.spec}`);
    assert.deepEqual(by('acme.stub'), []);
    assert.deepEqual(by('acme.near'), ['M1 ../../web/src/engine/mod/registry.js', 'M1 ../../web/src/engine/index.js']);
    // Not in --host mode: the package's own worlds get no such path.
    fs.mkdirSync(path.join(host, 'worlds'));
    fs.cpSync(path.join(host, 'mods/acme.stub'), path.join(host, 'worlds/acme.stub'), { recursive: true });
    w('worlds/acme.stub/index.js', idx('acme.stub', "import { hash } from '../../web/src/engine/mod/public.js';"));
    assert.deepEqual(checkModImports(path.join(host, 'worlds/acme.stub'), { root: host }).errors.map(e => e.rule), ['M1']);
  } finally { fs.rmSync(host, { recursive: true, force: true }); }
});

test('a test file inside a mod is skipped, but mod code cannot import it', () => {
  withPkg({ 'worlds/t.world/index.js': "import './test/helper.js';\nexport default { id: 't.world' };", 'worlds/t.world/test/helper.js': "import fs from 'node:fs';", 'worlds/t.world/test/a.test.mjs': "import t from 'node:test';" }, root => {
    assert.deepEqual(checkModImports(path.join(root, 'worlds/t.world'), { root }).errors.map(e => e.rule), ['M1']);
  });
});
