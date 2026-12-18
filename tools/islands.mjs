// Island files (islands/<handle>.json): the check `npm run check` runs and the scaffold behind
// `npm run new -- island <handle> [--github <login>]`. The rules themselves are islands/schema.js (pure, shared with apps).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateIsland, HANDLE_RE, GITHUB_RE, ISLAND_VERSION } from '../islands/schema.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIR = 'islands';
export const CODEOWNERS = '.github/CODEOWNERS';
/** Who reviews every island file, besides its own engineer. */
export const MAINTAINERS = ['@qin2500', '@matthxie'];

/** The registered world ids (worlds/index.js). */
export async function worldIds(root = ROOT) {
  const mods = (await import(pathToFileURL(path.join(root, 'worlds/index.js')).href)).default;
  return mods.map(m => m.id);
}

/** The island file names, sorted. */
export function islandFiles(root = ROOT) {
  const dir = path.join(root, DIR);
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
}

/** The CODEOWNERS line of an island file: its engineer (when the file names a GitHub login) and the maintainers. */
export const ownersLine = (handle, github) => `/${DIR}/${handle}.json ${[...new Set([...(github ? [`@${github}`] : []), ...MAINTAINERS])].join(' ')}`;

/** One problem string per bad island file or missing CODEOWNERS line. [] when all is well. worlds: the known world ids
 *  (default: worlds/index.js under root). */
export async function islandProblems(root = ROOT, { worlds = null } = {}) {
  const files = islandFiles(root);
  if (!files.length) return [];
  worlds ??= await worldIds(root);
  const out = [];
  const owners = fs.existsSync(path.join(root, CODEOWNERS)) ? fs.readFileSync(path.join(root, CODEOWNERS), 'utf8').split('\n').map(l => l.trim()) : [];
  const lineOf = p => owners.findIndex(l => l.split(/\s+/)[0] === p);
  const folder = lineOf(`/${DIR}/`);
  if (folder < 0) out.push(`${CODEOWNERS}: no "/${DIR}/ ${MAINTAINERS.join(' ')}" line`);
  for (const f of files) {
    const rel = `${DIR}/${f}`;
    let data;
    try { data = JSON.parse(fs.readFileSync(path.join(root, DIR, f), 'utf8')); } catch (e) { out.push(`${rel}: not valid JSON (${e.message.split('\n')[0]})`); continue; }
    const r = validateIsland(data, { file: f, worlds });
    for (const e of r.errors) out.push(`${rel}: ${e}`);
    if (!r.ok) continue;
    const at = lineOf(`/${rel}`);
    if (at < 0) { out.push(`${CODEOWNERS}: no line for ${rel}. Add: ${ownersLine(data.handle, data.github)}`); continue; }
    const who = owners[at].split(/\s+/).slice(1);
    for (const o of [...(data.github ? [`@${data.github}`] : []), ...MAINTAINERS]) if (!who.includes(o)) out.push(`${CODEOWNERS}: the line for ${rel} misses ${o}`);
    // the last matching pattern wins: the folder line must come first, or it would take every file back
    if (folder > at) out.push(`${CODEOWNERS}: the "/${DIR}/" line must come before the line for ${rel}`);
  }
  return out;
}

/**
 * `npm run new -- island <handle> [--github <login>]`: writes islands/<handle>.json ({ v, handle, github? }) and its
 * CODEOWNERS line. Throws with a message that says what to do; writes nothing then. Returns the file path.
 */
export function newIsland(handle, { github, root = ROOT } = {}) {
  if (!handle) throw new Error('missing id (your handle). Run: npm run new -- island <handle> [--github <login>]');
  if (!HANDLE_RE.test(handle)) throw new Error(`bad id "${handle}". A handle is lower-case letters, digits and "-", at most 39 characters.`);
  if (github !== undefined && (typeof github !== 'string' || !GITHUB_RE.test(github))) throw new Error(`bad GitHub login "${github}". Use letters, digits and single "-".`);
  const file = path.join(root, DIR, `${handle}.json`);
  if (fs.existsSync(file)) throw new Error(`${DIR}/${handle}.json already exists. Edit that file.`);
  const data = { v: ISLAND_VERSION, handle, ...(github ? { github } : {}) };
  const r = validateIsland(data, { file });
  if (!r.ok) throw new Error(r.errors.join('\n'));
  const co = path.join(root, CODEOWNERS);
  const text = fs.existsSync(co) ? fs.readFileSync(co, 'utf8') : '';
  const lines = text.replace(/\n+$/, '').split('\n');
  const mine = lines.reduce((last, l, i) => (l.trim().startsWith(`/${DIR}/`) ? i : last), -1);
  const add = [...(lines.some(l => l.trim().split(/\s+/)[0] === `/${DIR}/`) ? [] : [`/${DIR}/ ${MAINTAINERS.join(' ')}`]), ownersLine(handle, github)];
  if (mine >= 0) lines.splice(mine + 1, 0, ...add); else lines.push(...(text.trim() ? [''] : []), ...add);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(path.dirname(co), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  fs.writeFileSync(co, `${lines.join('\n')}\n`);
  return file;
}
