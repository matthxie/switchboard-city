// The generic plugin commands over the kind table (tools/kinds.mjs): new, check and list. No browser.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, getKind } from '../kinds.mjs';
import { writeIndexes, listPluginDirs } from '../plugins-index.mjs';
import { lintPlugin } from '../mod-lint.mjs';
import { runTests } from '../run-tests.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function walk(dir, fn) {
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n);
    if (fs.statSync(f).isDirectory()) walk(f, fn); else fn(f);
  }
}

/** Copies <folder>/<template> to <root>/<folder>/<id> and replaces kind.templateId with the id in every file. */
export function copyTemplate(kind, id, { root = ROOT, from = ROOT } = {}) {
  const src = path.join(from, kind.folder, kind.template), dest = path.join(root, kind.folder, id);
  if (!fs.existsSync(src)) throw new Error(`${kind.folder}/${kind.template} is missing: a kind needs a template folder (docs/plugins.md)`);
  fs.cpSync(src, dest, { recursive: true });
  walk(dest, f => {
    const text = fs.readFileSync(f, 'utf8');
    if (text.includes(kind.templateId)) fs.writeFileSync(f, text.replaceAll(kind.templateId, id));
  });
  return dest;
}

/**
 * `npm run new -- <kind> <id> [options]`: makes <folder>/<id> from the kind's template (or its own scaffold), then
 * regenerates the plugin indexes. Throws an Error whose message says what to do; writes nothing then.
 * opts: { root, extends, skinOnly } (the options must be in kind.newOptions).
 */
export async function newPlugin(kindName, id, { root = ROOT, ...opts } = {}) {
  const kind = getKind(kindName);
  const example = kind.kind === 'world' ? 'yourname.autumn' : 'my-product';
  if (!id) throw new Error(`missing id. Run: npm run new -- ${kind.kind} <id>   (for example: npm run new -- ${kind.kind} ${example})`);
  for (const [k, v] of Object.entries(opts)) {
    const flag = k.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
    if (v != null && v !== false && !kind.newOptions.includes(flag)) throw new Error(`a ${kind.kind} takes no --${flag}${kind.newOptions.length ? ` (it takes: ${kind.newOptions.map(o => `--${o}`).join(' ')})` : ''}`);
  }
  if (kind.id && !kind.id.re.test(id)) throw new Error(`bad id "${id}". ${kind.id.help}`);
  if (/^[_.]/.test(id)) throw new Error(`bad id "${id}": a folder starting with _ or . is not a plugin`);
  if (fs.existsSync(path.join(root, kind.folder, id))) throw new Error(`${kind.folder}/${id} already exists. Pick another id, or edit that folder.`);
  const dest = kind.scaffold ? await kind.scaffold(id, { root, ...opts }) : copyTemplate(kind, id, { root });
  writeIndexes(root);
  return dest;
}

/** Folder names under <folder>/ for `check <kind> all`: the template first, then every plugin folder (with or without its entry file). */
export function checkIds(kind, root = ROOT) {
  const dir = path.join(root, kind.folder);
  const all = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).sort() : [];
  return [...all.filter(n => n === kind.template), ...all.filter(n => n !== kind.template && !n.startsWith('_'))];
}

/**
 * `npm run plugin -- check <kind> <id>`: the kind's validator, the boundary lint of the folder and the plugin's own tests.
 * Returns { kind, id, ok, problems, lines, tests: { files, status, output } | null }. tests: false skips the tests.
 */
export async function checkPlugin(kindName, id, { root = ROOT, tests = true } = {}) {
  const kind = getKind(kindName);
  writeIndexes(root);
  const rel = `${kind.folder}/${id}`;
  const report = { kind: kind.kind, id, ok: false, problems: [], lines: [], tests: null };
  if (!fs.existsSync(path.join(root, rel))) {
    report.problems.push(`no ${kind.kind} "${id}": there is no ${rel}/ folder. Make one with: npm run new -- ${kind.kind} <id>`);
    return report;
  }
  const v = await kind.validate(id, { root, expectedId: id === kind.template ? kind.templateId : id });
  report.problems.push(...v.problems);
  report.lines.push(...v.lines);
  for (const e of lintPlugin(kind.folder, id, root).errors) report.problems.push(`boundary ${e.rule}: ${e.file}${e.spec ? ` (${e.spec})` : ''}${e.fix ? `: ${e.fix}` : ''}`);
  if (tests) {
    const t = runTests([`${rel}/${kind.tests}`], { root, quiet: true, regenerate: false });
    report.tests = t;
    if (t.status !== 0 && t.files.length) report.problems.push(`tests failed: ${t.summary || 'see node --test ' + t.files.join(' ')}`);
  }
  report.ok = !report.problems.length;
  return report;
}

/** `npm run plugin -- list [kind]`: [{ kind, id, folder }] of every registered plugin (templates not included). */
export function listPlugins(kindName = null, root = ROOT) {
  const kinds = kindName ? [getKind(kindName)] : KINDS;
  return kinds.flatMap(k => listPluginDirs(root, k.folder).map(id => ({ kind: k.kind, id, folder: `${k.folder}/${id}` })));
}
