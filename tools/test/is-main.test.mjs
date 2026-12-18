// A tool run through a symlinked path (node_modules/<pkg> linked by npm, a linked checkout, macOS /tmp -> /private/tmp)
// must still run. Every tool decides "am I the main module" with tools/is-main.mjs, which compares real paths.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listFiles } from '../mod-lint.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function withLink(fn) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'village-link-'));
  try {
    const link = path.join(tmp, 'pkg');
    fs.symlinkSync(REPO, link, 'dir');
    fn(link, tmp);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
const run = (file, args, cwd) => spawnSync(process.execPath, [file, ...args], { cwd, encoding: 'utf8', timeout: 60_000 });

test('tools run through a symlinked package path do their work', () => {
  withLink((link, tmp) => {
    const lint = run(path.join(link, 'tools/mod-lint.mjs'), [], tmp);
    assert.equal(lint.status, 0, lint.stderr);
    assert.match(lint.stdout, /^mod-lint: ok$/m);
    const idx = run(path.join(link, 'tools/plugins-index.mjs'), [], tmp);
    assert.match(idx.stdout, /plugin indexes (up to date|updated)/);
    const tests = run(path.join(link, 'tools/run-tests.mjs'), ['no/such/dir'], tmp);
    assert.equal(tests.status, 2);
    assert.match(tests.stderr, /no such folder or file: no\/such\/dir/);
    const list = run(path.join(link, 'tools/plugin.mjs'), ['list', 'overlay'], tmp);
    assert.equal(list.status, 0, list.stderr);
    assert.match(list.stdout, /message-traffic/);
  });
});

test('every tool with a main-module check uses isMain from tools/is-main.mjs', () => {
  const files = listFiles(path.join(REPO, 'tools'), ['.mjs']).filter(f => !/[\\/](test|test-support)[\\/]/.test(f));
  const bad = [];
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    if (/process\.argv\[1\][^\n]*import\.meta\.url|import\.meta\.url[^\n]*process\.argv\[1\]/.test(src)) bad.push(path.relative(REPO, f));
  }
  assert.deepEqual(bad, [], 'compare real paths with isMain(import.meta.url) from tools/is-main.mjs');
});
