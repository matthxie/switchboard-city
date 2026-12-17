#!/usr/bin/env node
// npm test: runs every *.test.mjs under contract engine render host worlds adapters overlays compat tools with node --test
// (no browser). `npm test -- adapters/switchboard tools/test/mod-layers.test.mjs` runs only those folders and files.
// The plugin indexes are regenerated first. Prints the test files it runs, then the node:test report.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeIndexes } from './plugins-index.mjs';
import { listFiles } from './mod-lint.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_DIRS = ['contract', 'engine', 'render', 'host', 'worlds', 'adapters', 'overlays', 'compat', 'tools'];

/** Test files for the given folders and files (paths from the package root), sorted and without duplicates. */
export function findTests(args = [], root = ROOT) {
  const targets = args.length ? args : DEFAULT_DIRS;
  const files = new Set();
  const missing = [];
  for (const t of targets) {
    const p = path.resolve(root, t);
    if (!fs.existsSync(p)) { if (args.length) missing.push(t); continue; }
    if (fs.statSync(p).isDirectory()) listFiles(p, ['.mjs']).filter(f => f.endsWith('.test.mjs')).forEach(f => files.add(f));
    else files.add(p);
  }
  return { files: [...files].map(f => path.relative(root, f).split(path.sep).join('/')).sort(), missing };
}

/**
 * Runs the tests of the given folders and files with node --test. Returns { files, missing, status, output, summary }:
 * status 0 when there is nothing to run. quiet: capture the output (summary: "N pass, M fail") instead of printing it.
 */
export function runTests(targets = [], { root = ROOT, quiet = false, regenerate = true } = {}) {
  const { files, missing } = findTests(targets, root);
  if (!files.length) return { files, missing, status: 0, output: '', summary: 'no tests' };
  if (regenerate) writeIndexes(root);
  const r = spawnSync(process.execPath, ['--test', ...files], { cwd: root, encoding: 'utf8', stdio: quiet ? 'pipe' : 'inherit' });
  const output = quiet ? `${r.stdout}${r.stderr}` : '';
  const count = k => (output.match(new RegExp(`^\\S+ ${k} (\\d+)$`, 'm')) || [])[1];
  const summary = quiet ? `${count('pass') ?? '?'} pass, ${count('fail') ?? '?'} fail` : '';
  return { files, missing, status: r.status ?? 1, output, summary };
}

function main(argv) {
  const { files, missing } = findTests(argv);
  if (missing.length) { console.error(`run-tests: no such folder or file: ${missing.join(', ')}`); return 2; }
  if (!files.length) { console.error(`run-tests: no *.test.mjs under ${argv.length ? argv.join(', ') : DEFAULT_DIRS.join(' ')}`); return 1; }
  console.log(`run-tests: ${files.length} test file(s)\n${files.map(f => `  ${f}`).join('\n')}\n`);
  return runTests(argv).status;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
