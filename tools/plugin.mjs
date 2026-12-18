#!/usr/bin/env node
// The plugin commands, one for every kind in tools/kinds.mjs (docs/plugins.md):
//   npm run new -- <kind> <id> [--extends <id>] [--skin-only]       make <folder>/<id> from the kind's template
//   npm run new -- island <handle> [--github <login>]               an island file, islands/<handle>.json (tools/islands.mjs)
//   npm run plugin -- check <kind> <id|all>                         validator + boundary lint + the plugin's own tests
//   npm run plugin -- list [kind]                                   the registered plugins
//   npm run preview -- <kind> <id> [--fixtures a,b] [--zoom z] [--base <id>]   render it beside its base
//   npm run preview -- gallery [--zoom z]                           every picture plugin x every fixture
// Presets: npm run skin -- <id> (= preview world <id>), npm run gallery (= preview gallery),
// npm run new-adapter -- <id> (= new adapter <id>), npm run mod -- new|check|shots (tools/mod.mjs, worlds).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kindNames, getKind } from './kinds.mjs';
import { parseArgs } from './plugins/args.mjs';
import { isMain } from './is-main.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const kinds = kindNames().join('|');
export const USAGE = `usage:
  npm run new -- <${kinds}> <id> [--extends <world id>] [--skin-only]
  npm run new -- island <handle> [--github <login>]
  npm run plugin -- check <${kinds}> <id|all>
  npm run plugin -- list [${kinds}]
  npm run preview -- <${kinds}> <id> [--fixtures a,b] [--zoom 0.25|0.5|1|2] [--base <world id>]
  npm run preview -- gallery [--zoom 0.25|0.5|1|2]`;

// An island is a file, not a plugin folder (no entry, index, lint or preview), so it is not a kind in tools/kinds.mjs.
async function cmdNewIsland(argv) {
  const { opts, positional } = parseArgs(argv, { values: ['github'], positionals: 2 }, USAGE);
  const [, handle, ...extra] = positional;
  if (extra.length) throw new Error(USAGE);
  const { newIsland } = await import('./islands.mjs');
  const file = newIsland(handle, { github: opts.github });
  console.log(`created ${path.relative(ROOT, file)} and its line in .github/CODEOWNERS`);
  console.log('next: add a name or a world if you like (islands/README.md), then run: npm run check');
  return 0;
}

async function cmdNew(argv) {
  if (argv[0] === 'island') return cmdNewIsland(argv);
  const { opts, positional } = parseArgs(argv, { values: ['extends'], flags: ['skin-only'], positionals: 2 }, USAGE);
  const [kindName, id, ...extra] = positional;
  if (!kindName || extra.length) throw new Error(USAGE);
  const { newPlugin } = await import('./plugins/core.mjs');
  const kind = getKind(kindName);
  const dest = await newPlugin(kind.kind, id, { extends: opts.extends, skinOnly: opts['skin-only'] });
  const rel = path.relative(ROOT, dest);
  console.log(`created ${rel}/`);
  if (opts['skin-only']) console.log(`edit ${rel}/skin.js (docs/skins.md)`);
  console.log(`next: edit ${rel}/${kind.entry}, then run: npm run plugin -- check ${kind.kind} ${id}`);
  if (kind.picture !== 'source' || kind.fixtures) console.log(`see it: npm run preview -- ${kind.kind} ${id}`);
  return 0;
}

/** Prints one check report the way `npm run mod -- check` always has: "ok  <id>" or "FAIL <id>", then details. */
export function printCheck(r, log = console.log) {
  log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.id}`);
  for (const l of r.lines) log(`       ${l}`);
  if (r.tests) log(`       tests: ${r.tests.files.length ? `${r.tests.files.length} file(s), ${r.tests.summary}` : 'none'}`);
  for (const p of r.problems) log(`     - ${p}`);
}

async function cmdCheck(argv) {
  const { opts, positional } = parseArgs(argv, { flags: ['no-tests'] }, USAGE);
  const [kindName, id] = positional;
  if (!kindName || !id || positional.length > 2) throw new Error(USAGE);
  const { checkPlugin, checkIds } = await import('./plugins/core.mjs');
  const kind = getKind(kindName);
  const ids = id === 'all' ? checkIds(kind) : [id];
  let failed = 0;
  for (const one of ids) {
    const r = await checkPlugin(kind.kind, one, { tests: !opts['no-tests'] });
    printCheck(r);
    if (!r.ok) failed++;
  }
  if (ids.length > 1) console.log(`${ids.length - failed}/${ids.length} ${kind.folder} ok`);
  return failed ? 1 : 0;
}

async function cmdList(argv) {
  const [kindName, ...extra] = argv;
  if (extra.length) throw new Error(USAGE);
  const { listPlugins } = await import('./plugins/core.mjs');
  for (const p of listPlugins(kindName ?? null)) console.log(`${p.kind.padEnd(8)} ${p.id.padEnd(24)} ${p.folder}/`);
  return 0;
}

async function cmdPreview(argv) {
  const lib = await import('./preview/lib.mjs');
  const a = lib.parsePreviewArgs(argv);
  const t0 = Date.now();
  if (a.mode === 'gallery') {
    const r = await lib.runGallery(a);
    console.log(`${path.relative(ROOT, r.index)}  (${r.images} images, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    if (r.failures.length) console.error(`gallery: ${r.failures.length} cell(s) failed to render (listed on the page)`);
    return r.failures.length ? 1 : 0;
  }
  const r = await lib.runPreview(a);
  if (r.base) console.log(`base: ${r.base}`);
  console.log(`${path.relative(ROOT, r.index)}  (${r.results.length} fixtures, ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const failed = r.results.filter(x => x.error).length;
  if (failed) console.error(`preview: ${failed} fixture(s) failed to render`);
  return failed ? 1 : 0;
}

const COMMANDS = { new: cmdNew, check: cmdCheck, list: cmdList, preview: cmdPreview };

export async function main(argv) {
  const run = COMMANDS[argv[0]];
  if (!run) { console.error(USAGE); return 2; }
  try { return await run(argv.slice(1)); } catch (e) {
    console.error(`${argv[0]}: ${e.message}`);
    return /^usage:|unknown (kind|option|fixture|world)|needs a value|--zoom|takes no|bad id|missing id|already exists/m.test(e.message) ? 2 : 1;
  }
}

if (isMain(import.meta.url)) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error(`plugin: ${e.stack || e.message}`); process.exit(1); });
