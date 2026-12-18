#!/usr/bin/env node
// npm run check: the whole local gate, in order. Stops at the first step that fails, exit code 1.
//   0 indexes  the committed plugin indexes equal what tools/plugins-index.mjs writes (it does not rewrite them), and
//              every island file (islands/<handle>.json) passes islands/schema.js and has its CODEOWNERS line
//   1 syntax   node --check on every .js and .mjs file (not node_modules, test-results, .tmp)
//   2 boundary node tools/mod-lint.mjs (rules M1-M7, E1, L1-L6)
//   3 types    no TypeScript here, so a plain check of the public entry files (see checkEntries below)
//   4 tests    npm test (tools/run-tests.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { lintAll, formatErrors } from './mod-lint.mjs';
import { staleIndexes } from './plugins-index.mjs';
import { isMain } from './is-main.mjs';
import { islandProblems } from './islands.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', 'test-results', '.tmp', '.git']);
export const ENTRIES = ['contract/index.js', 'engine/index.js', 'render/index.js', 'host/index.js', 'engine/mod/public.js'];
/** Contract functions that have no JSDoc block yet. Debt: document them, then remove the entry. */
export const UNDOCUMENTED = ['copyAgentFields'];

const rel = f => path.relative(ROOT, f).split(path.sep).join('/');

/** Every .js and .mjs file of the package. */
export function sourceFiles(root = ROOT) {
  const out = [];
  const walk = d => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(d, e.name)); }
      else if (/\.m?js$/.test(e.name)) out.push(path.join(d, e.name));
    }
  };
  walk(root);
  return out.sort();
}

/** node --check on each file, 8 at a time. Returns [{ file, message }]. */
export async function syntaxErrors(files) {
  const bad = [];
  let next = 0;
  const worker = async () => {
    while (next < files.length) {
      const f = files[next++];
      const r = await new Promise(res => {
        const p = spawn(process.execPath, ['--check', f], { stdio: ['ignore', 'ignore', 'pipe'] });
        let err = ''; p.stderr.on('data', d => { err += d; });
        p.on('close', code => res({ code, err }));
      });
      if (r.code !== 0) bad.push({ file: rel(f), message: r.err.trim().split('\n').slice(0, 4).join('\n') });
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return bad.sort((a, b) => (a.file < b.file ? -1 : 1));
}

// ---- types step ------------------------------------------------------------------------------------------------

const STRIP = src => src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

/** The names an entry file declares in its own export statements. `star` lists `export * from` sources (their names are not read from text). */
export function declaredExports(src) {
  const code = STRIP(src);
  const names = new Set(), star = [], from = new Map();
  for (const m of code.matchAll(/export\s*\*\s*as\s+(\w+)\s+from\s*['"]([^'"]+)['"]/g)) { names.add(m[1]); from.set(m[1], { file: m[2], as: '*' }); }
  for (const m of code.matchAll(/export\s*\*\s*from\s*['"]([^'"]+)['"]/g)) star.push(m[1]);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}\s*(?:from\s*['"]([^'"]+)['"])?/g)) {
    for (const part of m[1].split(',').map(s => s.trim()).filter(Boolean)) {
      const [orig, as] = part.split(/\s+as\s+/);
      names.add(as || orig);
      if (m[2]) from.set(as || orig, { file: m[2], as: orig });
    }
  }
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:const|let|var|function\*?|class)\s+(\w+)/g)) names.add(m[1]);
  return { names: [...names], star, from };
}

/** The declaration of `name` in a source text, and whether the line before it ends a JSDoc block. null when not declared here. */
export function declarationOf(src, name) {
  const lines = src.split('\n');
  const re = new RegExp(`^\\s*(?:export\\s+)?(?:async\\s+)?(?:function\\*?\\s+${name}\\b|const\\s+${name}\\s*=|class\\s+${name}\\b)`);
  const i = lines.findIndex(l => re.test(l));
  if (i < 0) return null;
  let j = i - 1;
  while (j >= 0 && lines[j].trim() === '') j--;
  const doc = j >= 0 && /\*\/\s*$/.test(lines[j]);
  let text = '';
  if (doc) { let k = j; while (k >= 0 && !/\/\*\*/.test(lines[k])) k--; text = lines.slice(Math.max(k, 0), j + 1).join('\n'); }
  return { line: i + 1, doc, jsdoc: text, isClass: /\bclass\s/.test(lines[i]) };
}

/** Follows `export { x as y } from` chains to the file that declares `name`. Returns { file, decl } or null. */
export function findDeclaration(file, name, depth = 0) {
  if (depth > 5 || !fs.existsSync(file)) return null;
  const src = fs.readFileSync(file, 'utf8');
  const decl = declarationOf(src, name);
  if (decl) return { file, decl };
  const at = declaredExports(src).from.get(name);
  return at ? findDeclaration(path.resolve(path.dirname(file), at.file), at.as, depth + 1) : null;
}

/**
 * The "types" step. There is no TypeScript here and no new dependency, so it checks what a type checker would catch at the
 * public edge, for the five entry files (contract/index.js, engine/index.js, render/index.js, host/index.js,
 * engine/mod/public.js):
 *  1. The entry imports without a link error (every re-exported name exists in the file it comes from).
 *  2. Every name the entry exports is bound to a defined value (not undefined), and every name written in an
 *     `export { ... }`, `export const|function|class` or `export * as` statement of the entry is in the module namespace.
 *  3. Every `export *` source resolves to a file.
 *  4. host/village.js: createVillage has a JSDoc block with @param tags for `host` and `options`.
 *  5. contract: every function that contract/index.js exports has a JSDoc block right before its declaration
 *     (UNDOCUMENTED lists the ones that still have none).
 * Returns a list of problem strings.
 */
export async function checkEntries(root = ROOT) {
  const problems = [];
  for (const entry of ENTRIES) {
    const file = path.join(root, entry);
    if (!fs.existsSync(file)) { problems.push(`${entry}: the entry file is missing`); continue; }
    const src = fs.readFileSync(file, 'utf8');
    const { names, star } = declaredExports(src);
    for (const s of star) {
      const target = path.resolve(path.dirname(file), s);
      if (!fs.existsSync(target)) problems.push(`${entry}: export * from '${s}' does not resolve to a file`);
    }
    let ns;
    try { ns = await import(pathToFileURL(file).href); } catch (e) { problems.push(`${entry}: does not load: ${e.message.split('\n')[0]}`); continue; }
    for (const n of names) if (!(n in ns)) problems.push(`${entry}: exports "${n}" in its text but not in the module`);
    for (const [n, v] of Object.entries(ns)) if (v === undefined) problems.push(`${entry}: export "${n}" is undefined`);
    if (!Object.keys(ns).length) problems.push(`${entry}: exports nothing`);
  }

  const village = fs.readFileSync(path.join(root, 'host/village.js'), 'utf8');
  const cv = declarationOf(village, 'createVillage');
  if (!cv) problems.push('host/village.js: createVillage is not declared');
  else if (!cv.doc) problems.push(`host/village.js:${cv.line}: createVillage lost its JSDoc block`);
  else for (const p of ['host', 'options']) if (!new RegExp(`@param\\s+\\{[^}]*\\}\\s+\\[?${p}\\b`).test(cv.jsdoc)) problems.push(`host/village.js:${cv.line}: the JSDoc of createVillage has no @param for ${p}`);

  const contractIndex = path.join(root, 'contract/index.js');
  if (fs.existsSync(contractIndex)) {
    const { from } = declaredExports(fs.readFileSync(contractIndex, 'utf8'));
    const ns = await import(pathToFileURL(contractIndex).href).catch(() => ({}));
    for (const [name, where] of from) {
      if (typeof ns[name] !== 'function') continue;
      const found = findDeclaration(path.resolve(path.dirname(contractIndex), where.file), where.as);
      if (!found) { problems.push(`contract/index.js: cannot find the declaration of ${name} (from ${where.file})`); continue; }
      const { file: source, decl } = found;
      if (decl.isClass) continue;
      if (!decl.doc && !UNDOCUMENTED.includes(name)) problems.push(`${rel(source)}:${decl.line}: ${name} has no JSDoc block (contract functions keep their JSDoc)`);
      else if (decl.doc && UNDOCUMENTED.includes(name)) problems.push(`${rel(source)}:${decl.line}: ${name} has JSDoc now: remove it from UNDOCUMENTED in tools/check.mjs`);
    }
  }
  return problems;
}

/** Step 0: one line per committed plugin index that differs from what tools/plugins-index.mjs would write. */
export function indexProblems(root = ROOT) {
  return staleIndexes(root).map(area => `  ${area}/index.js is out of date: run \`npm run plugins\` and commit it`);
}

// ---- runner ----------------------------------------------------------------------------------------------------

function fail(step, lines) {
  console.error(`\ncheck: FAILED at step ${step}\n${lines}`);
  return 1;
}

export async function main() {
  const t0 = Date.now();
  console.log('check 0/4 indexes: the committed plugin indexes are up to date; the island files are valid');
  const stale = indexProblems();
  if (stale.length) return fail('0 (indexes)', stale.join('\n'));
  console.log('  plugin indexes ok');
  const islands = await islandProblems();
  if (islands.length) return fail('0 (islands)', islands.map(p => `  ${p}`).join('\n'));
  console.log('  island files ok');

  console.log('check 1/4 syntax: node --check on every .js and .mjs');
  const files = sourceFiles();
  const bad = await syntaxErrors(files);
  if (bad.length) return fail('1 (syntax)', bad.map(b => `  ${b.file}\n${b.message}`).join('\n'));
  console.log(`  ${files.length} files ok`);

  console.log('check 2/4 boundary: tools/mod-lint.mjs');
  const { errors } = lintAll(ROOT);
  if (errors.length) return fail('2 (boundary)', formatErrors(errors));
  console.log('  mod-lint ok');

  console.log('check 3/4 types: entry exports are bound, createVillage and contract functions keep their JSDoc');
  const problems = await checkEntries();
  if (problems.length) return fail('3 (types)', problems.map(p => `  ${p}`).join('\n'));
  console.log(`  ${ENTRIES.length} entry files ok`);

  console.log('check 4/4 tests: npm test');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/run-tests.mjs')], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) return fail('4 (tests)', '  npm test failed; the report is above.');
  console.log(`\ncheck: the index check and all 4 steps passed in ${Math.round((Date.now() - t0) / 1000)} s`);
  return 0;
}

if (isMain(import.meta.url)) main().then(c => process.exit(c), e => { console.error(`check failed: ${e.stack || e.message}`); process.exit(1); });
