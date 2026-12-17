// tools/run-tests.mjs: which files it finds for no argument, a folder and a file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findTests, DEFAULT_DIRS } from '../run-tests.mjs';

test('no argument: every *.test.mjs under the default folders, none from test-support or node_modules', () => {
  const { files, missing } = findTests([]);
  assert.deepEqual(missing, []);
  assert.ok(files.length > 100);
  assert.ok(files.includes('tools/test/run-tests.test.mjs') && files.includes('engine/test/mod-registry.test.mjs'));
  assert.ok(files.every(f => f.endsWith('.test.mjs') && DEFAULT_DIRS.includes(f.split('/')[0]) && !f.includes('node_modules')));
  assert.deepEqual(files, [...files].sort());
});

test('a folder or a file narrows the run; an unknown path is reported', () => {
  const tools = findTests(['tools']).files;
  assert.ok(tools.length > 5 && tools.every(f => f.startsWith('tools/')));
  assert.deepEqual(findTests(['tools/test/mod-layers.test.mjs']).files, ['tools/test/mod-layers.test.mjs']);
  assert.deepEqual(findTests(['tools/test', 'tools/test/mod-layers.test.mjs']).files.filter(f => f.endsWith('mod-layers.test.mjs')), ['tools/test/mod-layers.test.mjs']);
  assert.deepEqual(findTests(['nope/here']).missing, ['nope/here']);
  assert.deepEqual(findTests(['adapters/none']).files, []);
});
