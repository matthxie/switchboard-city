import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { newAdapter } from '../new-adapter.mjs';

const pkg = new URL('../..', import.meta.url).pathname;
function temp() {
  const root = mkdtempSync(join(tmpdir(), 'village-na-'));
  mkdirSync(join(root, 'adapters'));
  cpSync(join(pkg, 'adapters/_template'), join(root, 'adapters/_template'), { recursive: true });
  return root;
}

test('copies the template, replaces the id, refuses repeats and bad ids', () => {
  const root = temp();
  try {
    newAdapter('my-product', root);
    assert.match(readFileSync(join(root, 'adapters/my-product/index.js'), 'utf8'), /id: 'my-product'/);
    assert.ok(!readFileSync(join(root, 'adapters/my-product/README.md'), 'utf8').includes('__ID__'));
    assert.match(readFileSync(join(root, 'adapters/index.js'), 'utf8'), /"my-product"/);
    assert.throws(() => newAdapter('my-product', root), /already exists/);
    assert.throws(() => newAdapter('Bad_Id', root), /bad id/);
    assert.throws(() => newAdapter('', root), /missing id/);
    assert.ok(!existsSync(join(root, 'adapters/Bad_Id')));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
