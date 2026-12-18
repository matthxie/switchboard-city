#!/usr/bin/env node
// Boundary lint (tools/README.md). Pure fs + regex, no engine imports.
//   node tools/mod-lint.mjs                lint the package: layer rules, the engine rule, every worlds/<id>/
//   node tools/mod-lint.mjs <id>...        lint only those worlds (plus the layer and engine rules)
//   node tools/mod-lint.mjs --host <dir>   lint <dir>/mods/<id>/ of a host app with the same M rules; '#agentville/mod'
//                                          is this package's public barrel (engine/mod/public.js)
//
// Mod rules (a world or a host mod), the same as Agentville's:
//   M1 only own files, the public barrel and grandfathered files   M2 no bare/node:/URL specifier, no import(<variable>)
//   M3 no other mod                                                 M4 folder name equals mod.id, `agentville.` is reserved
//   M5 no clock or random (crypto too)                              M6 only first-party mods may declare `ambient`
//   M7 no fetch/XMLHttpRequest/WebSocket/localStorage/sessionStorage/indexedDB/document/window/navigator
//   (M5 and M7 also match these names as properties of globalThis, self and window.)
// Package rules:
//   E1 engine/** never imports a plugin folder, except engine/mod/registry.js importing worlds/index.js
//   L1 layers go one way: contract <- engine <- render <- host. A file never imports a layer above it.
//   L2 an import across areas goes to the area's entry file (contract/index.js, engine/index.js, render/index.js, host/index.js)
//   L3 adapters/<id>/ and overlays/<id>/ import only contract/index.js and their own files
//   L4 plugins (worlds, adapters, overlays) never import each other
// Which plugin folders get which rules comes from the kind table (tools/kinds.mjs, field `lint`): M1-M7 for a kind with
// lint.mod (worlds), L3 for a kind with lint.contractOnly (adapters, overlays), M5 and M7 for a kind with lint.pure
// (adapters, overlays), E1's one exception from lint.engineImport. engine/** gets M7 (pure, no DOM; it reads its own clock).
//   L5 the layers never import plugins, demo/, fixtures/, tools/ or compat/
//   L6 layer files import no package and no node: module (the engine has no runtime dependencies)
// Comments never count. JSDoc `import('...')` types live in comments, so they are allowed. Test files are not linted
// by the L and E rules: a test may reach inside the area it tests.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, kindOfFolder } from './kinds.mjs';
import { isMain } from './is-main.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PUBLIC_SPEC = '#agentville/mod';
export const PUBLIC_FILE = 'engine/mod/public.js';
/** --host mode only: a host's deprecated stub that re-exports '#agentville/mod' (Agentville keeps it during the
 *  deprecation period, and its own lint accepts a relative import of it). Exactly this file; nothing else under web/src/engine. */
export const HOST_LEGACY_PUBLIC_FILE = 'web/src/engine/mod/public.js';
export const FIRST_PARTY = ['agentville.base', 'agentville.fantasy', 'agentville.dusk', 'agentville.frost'];
/** Grandfathered files a first-party world may still import from outside its folder (paths from the package root).
 *  Empty in the package: city-plan.js and styles-pool.js moved into worlds/agentville.fantasy/classic/. The mechanism stays. */
export const GRANDFATHERED = {};
/** Layer-rule exceptions: { 'path/of/importing/file.js': ['path/of/imported/file.js'] }. Each one is debt: remove it when fixed. */
export const LAYER_GRANDFATHERED = {
  // The dock debug overlay decodes a venue level with the fantasy world's decoder. Move decodeLevel to the contract or the mod kit.
  'host/compat/dock-debug.js': ['worlds/agentville.fantasy/venues.js'],
};
/** Same as MOD_ID_RE in engine/mod/registry.js (copied: this tool imports no engine code; a test keeps them equal). */
export const MOD_ID_RE = /^[a-z0-9]+(\.[a-z0-9][a-z0-9-]*)+$/;
export const WORLD_WORDS = /dock|harbou?r|ship|sloop|island|shore|sea_?deep|forest|porter|palace|villager|townsfolk/gi;
/** Where a global name is read: bare, or as a property of globalThis, self or window (never of another object). */
const GLOBAL_AT = String.raw`(?:(?<![\w$.])|(?<=(?<![\w$.])(?:globalThis|self|window)\s*\??\.\s*))`;
/** M5: clocks and random draws, including crypto (randomUUID, getRandomValues) and a bare Date() call (today's date). */
export const NONDETERMINISTIC = new RegExp(String.raw`Math\.random|Date\.now|performance\.now|new\s+Date\s*\(|${GLOBAL_AT}Date\s*\(|${GLOBAL_AT}crypto(?![\w$])`);

/** M7: browser/network/storage globals. Ownership hygiene (a mod owns no I/O), not a sandbox: mods are trusted code. */
export const HOST_GLOBALS = new RegExp(String.raw`${GLOBAL_AT}(fetch|XMLHttpRequest|WebSocket|localStorage|sessionStorage|indexedDB|document|window|navigator)(?![\w$])`);

/** The layers, lowest first. */
export const LAYERS = ['contract', 'engine', 'render', 'host'];
export const ENTRY = { contract: 'contract/index.js', engine: 'engine/index.js', render: 'render/index.js', host: 'host/index.js' };
export const PLUGIN_AREAS = KINDS.map(k => k.folder);
/** Plugin folders judged by the mod rules M1-M7 (kind.lint.mod). */
export const MOD_AREAS = KINDS.filter(k => k.lint.mod).map(k => k.folder);
/** Plugin folders that may import only contract/index.js and their own files (kind.lint.contractOnly, rule L3). */
export const CONTRACT_ONLY_AREAS = KINDS.filter(k => k.lint.contractOnly).map(k => k.folder);
const isModArea = area => MOD_AREAS.includes(area);
/** The ratchet looks at these (E2, tools/test/mod-ready-ratchet.test.mjs). render/art-classic and render/assets are
 *  Agentville's classic art, copied as is, so they are out of scope. */
export const RATCHET_DIRS = ['engine', 'render'];
export const RATCHET_SKIP = ['render/art-classic', 'render/assets'];

// ---- source scanning --------------------------------------------------------------------------------------------

/**
 * Walks a source text once and returns two strings of the same length as the input:
 *  - `noComments`: comments replaced by spaces (newlines kept), strings and templates kept;
 *  - `masked`: also every character inside a string or template text replaced by `_` (the quotes stay), so only real code is left.
 * Template `${...}` parts are code. A regex literal is skipped, so a quote inside it does not open a string.
 */
export function scanSource(src) {
  const n = src.length;
  const a = src.split(''); // noComments
  const b = src.split(''); // masked
  const blank = (arr, from, to) => { for (let k = from; k < to; k++) if (arr[k] !== '\n') arr[k] = ' '; };
  const hide = (from, to) => { for (let k = from; k < to; k++) if (b[k] !== '\n') b[k] = '_'; };
  const stack = []; // template nesting: brace depth at each open `${`
  let depth = 0;
  let prev = ''; // last significant code char, to tell a regex from a division
  let i = 0;
  const regexOk = () => prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev) || prev === '\n';
  let kw = '';
  const readTemplate = (start) => { // start is just after the opening backtick or after a closing `}` of ${}
    let k = start;
    while (k < n) {
      const c = src[k];
      if (c === '\\') { k += 2; continue; }
      if (c === '`') { hide(start, k); return k + 1; }
      if (c === '$' && src[k + 1] === '{') { hide(start, k); stack.push(depth); depth = 0; return k + 2; }
      k++;
    }
    hide(start, n);
    return n;
  };
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { let j = i; while (j < n && src[j] !== '\n') j++; blank(a, i, j); blank(b, i, j); i = j; continue; }
    if (c === '/' && d === '*') {
      let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2;
      blank(a, i, j); blank(b, i, j); i = j; continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      hide(i + 1, Math.min(j, n)); prev = 'a'; i = j + 1; continue;
    }
    if (c === '`') { i = readTemplate(i + 1); prev = 'a'; continue; }
    if (c === '/' && regexOk() && !(/[\w$)\]]/.test(prev))) {
      let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n') {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false;
        else if (src[j] === '/' && !cls) break;
        j++;
      }
      if (j < n && src[j] === '/') { hide(i + 1, j); i = j + 1; prev = 'a'; continue; }
    }
    if (c === '{') depth++;
    if (c === '}') {
      if (stack.length && depth === 0) { depth = stack.pop(); i = readTemplate(i + 1); prev = 'a'; continue; }
      depth--;
    }
    if (/[\w$]/.test(c)) { let j = i; while (j < n && /[\w$]/.test(src[j])) j++; kw = src.slice(i, j); prev = ['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new'].includes(kw) ? '(' : 'a'; i = j; continue; }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return { noComments: a.join(''), masked: b.join('') };
}

/** Source with comments, string and template text blanked, so only real identifiers are left. */
export function stripLiterals(src) {
  return scanSource(src).masked.replace(/(['"])_*\1/g, '""');
}

const IMPORT_FROM = /(?:^|[;}\n])[ \t]*(?:import|export)\b[^;'"`]*?\bfrom\s*(['"])(_*)\1/gd;
const IMPORT_DYN = /\bimport\s*\(\s*(['"])(_*)\1/gd;
const IMPORT_SIDE = /(?:^|[;}\n])[ \t]*import\s*(['"])(_*)\1/gd;
const DYN_RE = /\bimport\s*\(\s*(?!['"])/;

/** Every import/export-from/dynamic-import specifier in a source text. Comments and string contents are ignored. */
export function specifiers(src) {
  const { masked } = scanSource(src);
  const hits = [];
  for (const re of [IMPORT_FROM, IMPORT_DYN, IMPORT_SIDE]) {
    for (const m of masked.matchAll(re)) { const [s, e] = m.indices[2]; hits.push([s, src.slice(s, e)]); }
  }
  return hits.sort((x, y) => x[0] - y[0]).map(h => h[1]);
}

export function listFiles(dir, exts = ['.js', '.mjs']) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.git') out.push(...listFiles(p, exts)); }
    else if (exts.includes(path.extname(e.name))) out.push(p);
  }
  return out.sort();
}

function resolveFile(from, spec) {
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [base, base + '.js', base + '.mjs', path.join(base, 'index.js')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return base;
}
const inside = (dir, file) => { const r = path.relative(dir, file); return r !== '' && !r.startsWith('..') && !path.isAbsolute(r); };
const rel = (root, f) => path.relative(root, f).split(path.sep).join('/');
const isTestFile = (r) => /(^|\/)(test|test-support)\//.test(r) || /\.test\.mjs$/.test(r);

// ---- M5 and M7: purity -------------------------------------------------------------------------------------------

const PURITY_FIX = {
  mod: {
    M5: 'A world must be deterministic. Use hash(), ctx.rng(stream) and ctx.time.now instead of clocks and random.',
    M7: 'A mod owns no I/O or browser globals. It draws from its input; the host does the I/O.',
  },
  plugin: {
    M5: 'A plugin is deterministic: take the clock from its input (an adapter: opts.now; an overlay: frame.t) and derive any variation from the data.',
    M7: 'A plugin owns no I/O or browser globals: an adapter maps its input, an overlay draws on frame.ctx; the host does the I/O.',
  },
  engine: {
    M7: 'The engine is pure, with no DOM, storage or network. The host passes these in (createVillage options); drawing is render/.',
  },
};

/**
 * M5 and M7 for one source file: the first hit of each rule, as { rule, spec, fix }. `rules` picks M5, M7 or both;
 * `who` picks the fix text (mod, plugin, engine).
 */
export function purityHits(src, { rules = ['M5', 'M7'], who = 'mod' } = {}) {
  const hits = [];
  // An object key like `{ window: 1 }` is a property name, not the global.
  const keysOut = code => code.replace(/([{,]\s*)([A-Za-z]+)(\s*:)/g, '$1_$3');
  if (rules.includes('M5')) {
    const nd = keysOut(scanSource(src).masked).match(NONDETERMINISTIC);
    if (nd) hits.push({ rule: 'M5', spec: nd[0], fix: PURITY_FIX[who].M5 });
  }
  if (rules.includes('M7')) {
    const hg = keysOut(stripLiterals(src)).match(HOST_GLOBALS);
    if (hg) hits.push({ rule: 'M7', spec: hg[1], fix: PURITY_FIX[who].M7 });
  }
  return hits;
}

// ---- M rules: a world or a host mod -----------------------------------------------------------------------------

/**
 * Lint one mod folder (worlds/<id>/ or <host>/mods/<id>/). Rules M1-M7 as in the header. Plus L4 when a world imports an
 * adapter or overlay.
 * @param {string} modDir
 * @param {{ root?: string, publicFile?: string, firstParty?: string[], grandfathered?: Record<string,string[]> }} [opts]
 *   root: the folder that error paths are relative to (default: this package); publicFile: the file '#agentville/mod'
 *   means (default: root/engine/mod/public.js); firstParty: ids that may use the `agentville.` prefix and `ambient`;
 *   alsoPublic: more absolute file paths that count as the public barrel (--host: the host's deprecated stub).
 * @returns {{ errors: { file: string, spec: string, rule: string, fix?: string }[] }}
 */
export function checkModImports(modDir, { root = ROOT, publicFile = path.join(root, PUBLIC_FILE), firstParty = FIRST_PARTY, grandfathered = GRANDFATHERED, alsoPublic = [] } = {}) {
  const errors = [];
  const dir = path.resolve(modDir);
  const id = path.basename(dir);
  const siblings = path.dirname(dir); // worlds/ or <host>/mods/
  const allowed = (grandfathered[id] || []).map(f => path.join(root, f));
  const err = (file, spec, rule, fix) => errors.push({ file: rel(root, file), spec, rule, ...(fix ? { fix } : {}) });

  const indexFile = path.join(dir, 'index.js');
  if (!id.startsWith('_')) {
    const indexCode = fs.existsSync(indexFile) ? scanSource(fs.readFileSync(indexFile, 'utf8')) : null;
    const m = indexCode && indexCode.noComments.match(/\bid\s*:\s*['"]([^'"]+)['"]/);
    if (!m) err(indexFile, '', 'M4', `${id}/index.js must export a mod with id: '${id}'.`);
    else if (m[1] !== id) err(indexFile, m[1], 'M4', `The folder name and mod.id must be equal: rename the folder to ${m[1]} or set id: '${id}'.`);
    if (!MOD_ID_RE.test(id)) err(dir, id, 'M4', `A mod id is reverse-DNS, like acme.world: lowercase letters, digits and dots, ${MOD_ID_RE}.`);
    if (!id.startsWith('agentville.') && indexCode) {
      const code0 = indexCode.masked;
      if (/(^|[\s,{])ambient\s*[:,(}]/.test(code0) || /\.ambient\s*=/.test(code0)) err(indexFile, 'ambient', 'M6', 'Only first-party mods may declare `ambient`: it is not part of the v1 mod API. Remove it.');
    }
    if (id.startsWith('agentville.') && !firstParty.includes(id)) err(dir, id, 'M4', 'The `agentville.` id prefix is reserved for first-party mods. Pick your own prefix, like acme.world.');
  }

  for (const f of listFiles(dir)) {
    if (isTestFile(rel(dir, f))) continue; // a mod's own tests may use node:test and reach into the package
    const src = fs.readFileSync(f, 'utf8');
    const { masked } = scanSource(src);
    if (DYN_RE.test(masked)) err(f, 'import(<non-literal>)', 'M2', 'import() needs a string literal: a mod loads no code by computed name.');
    for (const h of purityHits(src)) err(f, h.spec, h.rule, h.fix);
    for (const spec of specifiers(src)) {
      if (spec === PUBLIC_SPEC) continue;
      if (!/^\.{1,2}\//.test(spec)) { err(f, spec, 'M2', `Import only '#agentville/mod' and your own files: ${spec} is a package, a node: module or a URL.`); continue; }
      const target = resolveFile(f, spec);
      if (target === publicFile || alsoPublic.includes(target)) continue;
      if (allowed.includes(target)) continue;
      if (inside(dir, target)) {
        if (isTestFile(rel(dir, target))) err(f, spec, 'M1', 'Test files are not part of the mod: do not import them from mod code.');
        continue;
      }
      const tr = rel(root, target);
      if (PLUGIN_AREAS.some(a => !isModArea(a) && tr.startsWith(a + '/'))) err(f, spec, 'L4', 'Plugins never import each other. Share data through the snapshot contract.');
      else if (inside(siblings, target)) err(f, spec, 'M3', 'A mod never imports another mod. Share code with `extends` and ctx.parent.');
      else err(f, spec, 'M1', "A mod imports only its own files and '#agentville/mod'. Move the code into your folder or use the public barrel.");
    }
  }
  return { errors };
}

/** Every <area>/<id> folder (including `_template`); the default area is the mod kind's folder, worlds/. */
export function modDirs(root = ROOT, area = MOD_AREAS[0]) {
  const dir = path.join(root, area);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => path.join(dir, e.name)).sort();
}

/**
 * Lint a host app's own mods: <hostDir>/mods/<id>/ with the M rules. '#agentville/mod' is this package's public barrel.
 * No id is first-party, so `agentville.*` ids and `ambient` fail (M4, M6). A relative import of the host's deprecated stub
 * <host>/web/src/engine/mod/public.js counts as '#agentville/mod' (HOST_LEGACY_PUBLIC_FILE).
 */
export function checkHostMods(hostDir, { ids = null, package: pkgRoot = ROOT } = {}) {
  const host = path.resolve(hostDir);
  const errors = [];
  const modsDir = path.join(host, 'mods');
  if (!fs.existsSync(modsDir)) return { errors: [{ file: 'mods', spec: '', rule: 'M0', fix: `No ${modsDir} folder. A host keeps its mods in <dir>/mods/<id>/.` }] };
  for (const d of modDirs(host, 'mods')) {
    if (ids && !ids.includes(path.basename(d))) continue;
    errors.push(...checkModImports(d, { root: host, publicFile: path.join(pkgRoot, PUBLIC_FILE), firstParty: [], grandfathered: {}, alsoPublic: [path.join(host, HOST_LEGACY_PUBLIC_FILE)] }).errors);
  }
  return { errors };
}

// ---- E1 and L rules: the package -------------------------------------------------------------------------------

/** Files of an area that the L and E rules look at: no tests, no test support. */
function areaFiles(root, dir) {
  return listFiles(path.join(root, dir)).filter(f => !isTestFile(rel(root, f)));
}

/** E1: nothing under engine/** imports a plugin folder, except kind.lint.engineImport -> <folder>/index.js
 *  (engine/mod/registry.js -> worlds/index.js). */
export function checkEngineImports(root = ROOT) {
  const errors = [];
  const kinds = KINDS.map(k => ({ k, dir: path.join(root, k.folder), via: k.lint.engineImport && path.join(root, k.lint.engineImport) }));
  for (const f of areaFiles(root, 'engine')) {
    for (const spec of specifiers(fs.readFileSync(f, 'utf8'))) {
      if (!/^\.{1,2}\//.test(spec)) continue;
      const target = resolveFile(f, spec);
      const hit = kinds.find(x => inside(x.dir, target));
      if (!hit) continue;
      if (f === hit.via && target === path.join(hit.dir, 'index.js')) continue;
      const fix = hit.via
        ? `The engine knows no ${hit.k.kind}. Only ${hit.k.lint.engineImport} may import ${hit.k.folder}/index.js; pass anything else in through the mod API.`
        : `The engine knows no ${hit.k.kind}. A host passes ${hit.k.folder} in; the engine never imports ${hit.k.folder}/.`;
      errors.push({ file: rel(root, f), spec, rule: 'E1', fix });
    }
  }
  return { errors };
}

/** Where a package-relative path (like "engine/sim/actor.js") lives. */
export function areaOf(r) {
  const [top, second] = r.split('/');
  if (LAYERS.includes(top)) return { kind: 'layer', name: top };
  if (PLUGIN_AREAS.includes(top)) return second && r.split('/').length > 2 ? { kind: 'plugin', area: top, id: second, name: `${top}/${second}` } : { kind: 'plugin-index', area: top, name: top };
  return { kind: 'other', name: top };
}

/** L1-L6. Returns { errors } like the others. */
export function checkLayerImports(root = ROOT) {
  const errors = [];
  const files = [
    ...LAYERS.flatMap(l => areaFiles(root, l)),
    ...PLUGIN_AREAS.flatMap(a => areaFiles(root, a)),
    ...areaFiles(root, 'demo'),
    ...(fs.existsSync(path.join(root, 'index.js')) ? [path.join(root, 'index.js')] : []),
  ];
  for (const f of files) {
    const fr = rel(root, f);
    const from = areaOf(fr);
    if (from.kind === 'plugin-index') continue; // generated
    const grand = (LAYER_GRANDFATHERED[fr] || []).map(p => path.join(root, p));
    const err = (spec, rule, fix) => errors.push({ file: fr, spec, rule, fix });
    for (const spec of specifiers(fs.readFileSync(f, 'utf8'))) {
      if (!/^\.{1,2}\//.test(spec)) {
        if (from.kind === 'layer' && !(from.name === 'engine' && spec === PUBLIC_SPEC)) err(spec, 'L6', `${from.name}/ imports no package and no node: module (it runs in the browser with no dependencies). Remove ${spec}.`);
        else if (from.kind === 'plugin' && CONTRACT_ONLY_AREAS.includes(from.area)) err(spec, 'L3', `${from.area}/${from.id}/ imports only contract/index.js and its own files. Remove ${spec}.`);
        continue; // worlds: M2 owns bare specifiers
      }
      const target = resolveFile(f, spec);
      if (grand.includes(target)) continue;
      const tr = rel(root, target);
      const to = areaOf(tr);
      if (from.kind === 'plugin' && to.name === from.name) continue;
      if (from.kind === 'plugin' && isModArea(from.area)) {
        if (to.kind === 'plugin' && !isModArea(to.area)) err(spec, 'L4', 'Plugins never import each other. Share data through the snapshot contract.');
        continue; // the rest is M1/M3
      }
      if (from.kind === 'plugin') { // adapters, overlays
        if (to.kind === 'plugin' || to.kind === 'plugin-index') err(spec, 'L4', 'Plugins never import each other. Share data through the snapshot contract.');
        else if (CONTRACT_ONLY_AREAS.includes(from.area) && tr !== ENTRY.contract) err(spec, 'L3', `${from.area}/${from.id}/ imports only contract/index.js and its own files: import '${rel(path.dirname(f), path.join(root, ENTRY.contract))}'.`);
        continue;
      }
      if (from.kind === 'layer') {
        if (to.kind === 'plugin' || to.kind === 'plugin-index') {
          if (from.name === 'engine') continue; // E1
          err(spec, 'L5', `${from.name}/ never imports plugins. A host passes worlds, adapters and overlays in.`);
        } else if (to.kind === 'other') {
          if (to.name === 'index.js') continue;
          err(spec, 'L5', `${from.name}/ never imports ${to.name}/. Keep it out of the layers.`);
        } else if (to.name !== from.name) {
          if (LAYERS.indexOf(to.name) > LAYERS.indexOf(from.name)) err(spec, 'L1', `Layers go one way: contract <- engine <- render <- host. ${from.name}/ cannot import ${to.name}/.`);
          else if (tr !== ENTRY[to.name]) err(spec, 'L2', `Import ${to.name}/ through its entry file: use '${rel(path.dirname(f), path.join(root, ENTRY[to.name]))}'.`);
        }
        continue;
      }
      // demo/ and the root index.js: consumers of the layers
      if (to.kind === 'layer' && to.name !== (from.kind === 'layer' ? from.name : '') && tr !== ENTRY[to.name]) {
        err(spec, 'L2', `Import ${to.name}/ through its entry file: use '${rel(path.dirname(f), path.join(root, ENTRY[to.name]))}'.`);
      }
    }
  }
  return { errors };
}

/** Plugin folders that get M5 and M7 from the kind table (kind.lint.pure), besides the mod kind, which has them as M rules. */
export const PURE_AREAS = KINDS.filter(k => k.lint.pure && !k.lint.mod).map(k => k.folder);

/** M5 and M7 for adapters/ and overlays/ (kind.lint.pure), and M7 for engine/** (the engine reads its own clock). */
export function checkPurity(root = ROOT) {
  const errors = [];
  const scan = (files, opts) => {
    for (const f of files) for (const h of purityHits(fs.readFileSync(f, 'utf8'), opts)) errors.push({ file: rel(root, f), spec: h.spec, rule: h.rule, fix: h.fix });
  };
  scan(PURE_AREAS.flatMap(a => areaFiles(root, a)), { who: 'plugin' });
  scan(areaFiles(root, 'engine'), { rules: ['M7'], who: 'engine' });
  return { errors };
}

// ---- ratchet input ---------------------------------------------------------------------------------------------

/** Files the E2 ratchet counts: engine/** and render/**, without tests, render/art-classic and render/assets. */
export function ratchetFiles(root = ROOT) {
  return RATCHET_DIRS.flatMap(d => listFiles(path.join(root, d)))
    .filter(f => { const r = rel(root, f); return !isTestFile(r) && !RATCHET_SKIP.some(s => r === s || r.startsWith(s + '/')); });
}

/** E2 input: world-word count per file in the ratchet scope (only files with at least one hit). Comments count, as before. */
export function countWorldWords(root = ROOT) {
  const counts = {};
  for (const f of ratchetFiles(root)) {
    const n = (fs.readFileSync(f, 'utf8').match(WORLD_WORDS) || []).length;
    if (n) counts[rel(root, f)] = n;
  }
  return counts;
}

export function lintAll(root = ROOT, ids = null) {
  const errors = [...checkEngineImports(root).errors, ...checkLayerImports(root).errors, ...checkPurity(root).errors];
  for (const area of MOD_AREAS) {
    for (const d of modDirs(root, area)) {
      if (ids && !ids.includes(path.basename(d))) continue;
      errors.push(...checkModImports(d, { root }).errors);
    }
  }
  return { errors };
}

/**
 * The boundary lint of one plugin folder (<folder>/<id>/ of a kind in tools/kinds.mjs): the mod rules when the kind has
 * lint.mod, and every L rule error in that folder. Duplicates (an L4 both rule sets find) count once.
 */
export function lintPlugin(folder, id, root = ROOT) {
  const kind = kindOfFolder(folder);
  if (!kind) throw new Error(`lintPlugin: ${folder}/ is not a plugin folder (tools/kinds.mjs): ${PLUGIN_AREAS.join(', ')}`);
  const dir = path.join(root, folder, id);
  const own = `${folder}/${id}/`;
  const errors = [
    ...(kind.lint.mod ? checkModImports(dir, { root }).errors : []),
    ...checkLayerImports(root).errors.filter(e => e.file.startsWith(own)),
    ...(kind.lint.pure && !kind.lint.mod ? checkPurity(root).errors.filter(e => e.file.startsWith(own)) : []),
  ];
  const seen = new Set();
  return { errors: errors.filter(e => { const k = `${e.rule} ${e.file} ${e.spec}`; return seen.has(k) ? false : (seen.add(k), true); }) };
}

export function formatErrors(errors) {
  return errors.map(e => `${e.rule}  ${e.file}  ${e.spec}${e.fix ? `\n      fix: ${e.fix}` : ''}`).join('\n');
}

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2);
  const hostAt = args.indexOf('--host');
  let result, label = 'mod-lint';
  if (hostAt >= 0) {
    const dir = args[hostAt + 1];
    if (!dir) { console.error('usage: node tools/mod-lint.mjs --host <dir> [id...]'); process.exit(2); }
    const ids = args.filter((_, i) => i !== hostAt && i !== hostAt + 1);
    result = checkHostMods(dir, { ids: ids.length ? ids : null });
    label = `mod-lint --host ${dir}`;
  } else {
    result = lintAll(ROOT, args.length ? args : null);
  }
  const { errors } = result;
  if (errors.length) console.error(formatErrors(errors));
  console.log(errors.length ? `${label}: ${errors.length} error(s)` : `${label}: ok`);
  process.exit(errors.length ? 1 : 0);
}
