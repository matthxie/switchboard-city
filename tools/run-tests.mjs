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

function main(argv) {
  const { files, missing } = findTests(argv);
  if (missing.length) { console.error(`run-tests: no such folder or file: ${missing.join(', ')}`); return 2; }
  if (!files.length) { console.error(`run-tests: no *.test.mjs under ${argv.length ? argv.join(', ') : DEFAULT_DIRS.join(' ')}`); return 1; }
  writeIndexes(ROOT);
  console.log(`run-tests: ${files.length} test file(s)\n${files.map(f => `  ${f}`).join('\n')}\n`);
  const r = spawnSync(process.execPath, ['--test', ...files], { cwd: ROOT, stdio: 'inherit' });
  return r.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
