// The island file schema (islands/<handle>.json, version 1): the rules in one pure module, so `npm run check`
// (tools/islands.mjs) and an app that reads the files use the same ones. No imports, no I/O: pass the file name and the
// known world ids in. See islands/README.md.

export const ISLAND_VERSION = 1;
/** An engineer handle: lower-case letters, digits and "-", starting with a letter or digit, at most 39 characters. */
export const HANDLE_RE = /^[a-z0-9][a-z0-9-]{0,38}$/;
/** A GitHub login: letters, digits and single hyphens, not at either end, at most 39 characters. */
export const GITHUB_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
/** The island name: one line, at most this many characters. */
export const NAME_MAX = 40;
/** Every key a version 1 file may have. */
export const ISLAND_KEYS = Object.freeze(['v', 'handle', 'github', 'name', 'world', 'decor']);

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const show = v => (JSON.stringify(v) ?? String(v)).slice(0, 60);
// a line break or another control character
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

/**
 * Checks one island file against version 1.
 * @param {unknown} data the parsed JSON
 * @param {{ file?: string, worlds?: Iterable<string> }} [opts] file: its name (or path); then it must be `<handle>.json`.
 *   worlds: the registered world ids; then `world` must be one of them (without it, only its type is checked)
 * @returns {{ ok: boolean, errors: string[] }} each error names the field and says what to write
 */
export function validateIsland(data, { file, worlds } = {}) {
  const errors = [], err = m => errors.push(m);
  if (!isObj(data)) return { ok: false, errors: [`expected an object like { "v": 1, "handle": "ana" }, got ${Array.isArray(data) ? 'an array' : show(data)}.`] };
  for (const k of Object.keys(data)) if (!ISLAND_KEYS.includes(k)) err(`${k}: unknown key. A version ${ISLAND_VERSION} island file has only ${ISLAND_KEYS.join(', ')}.`);
  if (data.v !== undefined && data.v !== ISLAND_VERSION) err(`v: expected ${ISLAND_VERSION}, got ${show(data.v)}.`);
  if (typeof data.handle !== 'string' || !HANDLE_RE.test(data.handle))
    err(`handle: expected your engineer handle (lower-case letters, digits and "-", at most 39), got ${show(data.handle)}.`);
  if (file !== undefined) {
    const base = String(file).split(/[\\/]/).pop();
    if (typeof data.handle === 'string' && base !== `${data.handle}.json`) err(`handle: the file must be named after it (${data.handle}.json), not ${base}.`);
  }
  if (data.github !== undefined && (typeof data.github !== 'string' || !GITHUB_RE.test(data.github)))
    err(`github: expected a GitHub login (letters, digits and single "-"), got ${show(data.github)}.`);
  if (data.name !== undefined) {
    if (typeof data.name !== 'string' || !data.name.trim()) err(`name: expected a non-empty string, got ${show(data.name)}. Leave it out to show your handle.`);
    else if (CONTROL.test(data.name)) err('name: expected one line of text, without line breaks or control characters.');
    else if ([...data.name].length > NAME_MAX) err(`name: at most ${NAME_MAX} characters, got ${[...data.name].length}.`);
  }
  if (data.world !== undefined) {
    const known = worlds ? new Set(worlds) : null;
    if (typeof data.world !== 'string' || !data.world) err(`world: expected a world id like "agentville.dusk", got ${show(data.world)}.`);
    else if (known && !known.has(data.world)) err(`world: "${data.world}" is not a registered world. Known: ${[...known].sort().join(', ')}.`);
  }
  if (data.decor !== undefined && !(Array.isArray(data.decor) && data.decor.length === 0))
    err('decor: must be an empty array (decor is not supported yet), or leave it out.');
  return { ok: !errors.length, errors };
}

/**
 * The Switchboard adapter's `islands` input from parsed island files: { [handle]: { name?, world? } }. Files that do not
 * validate are left out.
 * @param {unknown[]} files parsed island files
 * @param {{ worlds?: Iterable<string> }} [opts]
 * @returns {Record<string, { name?: string, world?: string }>}
 */
export function islandsInput(files, { worlds } = {}) {
  const out = {};
  for (const f of Array.isArray(files) ? files : []) {
    if (!validateIsland(f, { worlds }).ok) continue;
    out[f.handle] = { ...(f.name !== undefined ? { name: f.name } : {}), ...(f.world !== undefined ? { world: f.world } : {}) };
  }
  return out;
}
