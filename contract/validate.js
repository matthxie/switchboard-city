// Boundary check of a SnapshotSource (contract/types.js). Pure. Structural problems are errors (the village cannot draw
// the input); unknown extra fields are allowed (the contract is additive). Every message names the path and the fix.
import { SNAPSHOT_VERSION } from './version.js';

/** Thrown by assertSnapshot. `errors` holds one line per problem. */
export class SnapshotError extends Error {
  constructor(errors) {
    super(`invalid snapshot (contract v${SNAPSHOT_VERSION}):\n  - ${errors.join('\n  - ')}`);
    this.name = 'SnapshotError';
    this.errors = errors;
  }
}

/** Contract 1.3 `layout` values. */
const LAYOUTS = ['apart', 'shared'];
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isNum = x => typeof x === 'number' && Number.isFinite(x);
const kindOf = x => (x === null ? 'null' : Array.isArray(x) ? 'an array' : typeof x);
// Each element of a list must be an object: makeView reads fields of every element.
const objItems = (errs, path, list, shape) => list.forEach((x, i) => { if (!isObj(x)) errs.push(`${path}[${i}]: expected an object like ${shape}, got ${kindOf(x)}. Remove the entry or send an object.`); });
// agents[] and everyone[] elements share this: prs must be an array of { id } objects.
const prsOf = (errs, p, prs) => {
  if (prs === undefined || prs === null) return;
  if (!Array.isArray(prs)) errs.push(`${p}.prs: expected an array of { id }, got ${typeof prs}.`);
  else objItems(errs, `${p}.prs`, prs, '{ id }');
};
const optType = (errs, path, v, type, fix) => { if (v !== undefined && v !== null && typeof v !== type) errs.push(`${path}: expected a ${type}, got ${typeof v}. ${fix}`); };

/**
 * @param {unknown} src a SnapshotSource
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateSnapshot(src) {
  const errs = [];
  if (!isObj(src)) return { ok: false, errors: [`snapshot: expected an object like { agents: [...] }, got ${src === null ? 'null' : Array.isArray(src) ? 'an array' : typeof src}.`] };
  if (src.v !== undefined && !(Number.isInteger(src.v) && src.v >= 1)) errs.push(`v: expected a positive integer contract version, got ${JSON.stringify(src.v)}. Leave it out for v1.`);
  else if (src.v > SNAPSHOT_VERSION) errs.push(`v: snapshot is contract v${src.v}, this package reads up to v${SNAPSHOT_VERSION}. Upgrade the village package.`);
  if (src.now !== undefined && !isNum(src.now)) errs.push(`now: expected a number of ms since the epoch, got ${JSON.stringify(src.now)}. Leave it out to use the host clock.`);
  if (!Array.isArray(src.agents)) errs.push(`agents: expected an array of agents, got ${src.agents === undefined ? 'nothing' : typeof src.agents}. Send [] when there are none.`);
  else {
    const seen = new Set();
    src.agents.forEach((a, i) => {
      const p = `agents[${i}]`;
      if (!isObj(a)) { errs.push(`${p}: expected an object, got ${a === null ? 'null' : typeof a}.`); return; }
      if (typeof a.id !== 'string' || !a.id) errs.push(`${p}.id: expected a non-empty string id, got ${JSON.stringify(a.id)}. Give every agent a stable string id.`);
      else if (seen.has(a.id)) errs.push(`${p}.id: duplicate id "${a.id}". Ids must be unique in one snapshot.`);
      else seen.add(a.id);
      optType(errs, `${p}.name`, a.name, 'string', 'Use the label text.');
      optType(errs, `${p}.project`, a.project, 'string', 'Use the project (island) name.');
      optType(errs, `${p}.bucket`, a.bucket, 'string', 'Use building, waiting, stalled or resting.');
      prsOf(errs, p, a.prs);
      if (a.needsYou !== undefined && a.needsYou !== null && typeof a.needsYou !== 'boolean') errs.push(`${p}.needsYou: expected a boolean, got ${JSON.stringify(a.needsYou)?.slice(0, 40)}. Send true when the agent waits on the viewer; leave it out otherwise.`);
      for (const k of ['since', 'lastActivityAt']) if (a[k] !== undefined && a[k] !== null && !isNum(a[k])) errs.push(`${p}.${k}: expected ms as a number, got ${JSON.stringify(a[k])}.`);
    });
  }
  if (src.everyone !== undefined && src.everyone !== null) {
    if (!Array.isArray(src.everyone)) errs.push(`everyone: expected an array of agents, got ${typeof src.everyone}.`);
    else src.everyone.forEach((a, i) => {
      if (!isObj(a)) errs.push(`everyone[${i}]: expected an agent object like { id }, got ${kindOf(a)}. Remove the entry or send an object.`);
      else prsOf(errs, `everyone[${i}]`, a.prs);
    });
  }
  if (src.projects !== undefined && src.projects !== null) {
    if (!Array.isArray(src.projects)) errs.push(`projects: expected an array of { name }, got ${typeof src.projects}.`);
    else src.projects.forEach((p, i) => {
      if (!isObj(p) || typeof p.name !== 'string') errs.push(`projects[${i}].name: expected a string project name. Every project needs a name.`);
      else if (p.prs !== undefined && p.prs !== null && !Array.isArray(p.prs)) errs.push(`projects[${i}].prs: expected an array of { id, live }, got ${typeof p.prs}.`);
      else if (Array.isArray(p.prs)) objItems(errs, `projects[${i}].prs`, p.prs, '{ id, live }');
      if (isObj(p) && p.world !== undefined && p.world !== null && (typeof p.world !== 'string' || !p.world))
        errs.push(`projects[${i}].world: expected a world id string like 'agentville.dusk', got ${JSON.stringify(p.world)?.slice(0, 40)}. Leave it out to draw this project with the village's world.`);
      if (isObj(p) && p.label !== undefined && p.label !== null && typeof p.label !== 'string')
        errs.push(`projects[${i}].label: expected a string (the sign's text), got ${kindOf(p.label)}. Leave it out to show the project name.`);
    });
  }
  if (src.dock !== undefined && src.dock !== null) {
    if (!isObj(src.dock)) errs.push(`dock: expected { loading, sailed, total, level } or null, got ${typeof src.dock}. Send null for no PR venue.`);
    else for (const k of ['loading', 'sailed']) if (src.dock[k] !== undefined && !Array.isArray(src.dock[k])) errs.push(`dock.${k}: expected an array, got ${typeof src.dock[k]}.`);
  }
  for (const k of ['hideQuiet', 'reduceMotion', 'demo']) optType(errs, k, src[k], 'boolean', '');
  if (src.layout !== undefined && src.layout !== null && !LAYOUTS.includes(src.layout))
    errs.push(`layout: expected 'apart' or 'shared', got ${JSON.stringify(src.layout)?.slice(0, 40)}. Send 'apart' to give every project its own area; leave it out for the shared layout.`);
  if (src.places !== undefined && src.places !== null && (!Array.isArray(src.places) || src.places.some(n => typeof n !== 'string' || !n)))
    errs.push(`places: expected an array of project names (strings), got ${JSON.stringify(src.places)?.slice(0, 40)}. Leave it out when no project has a place of its own.`);
  if (src.counts !== undefined && src.counts !== null && !isObj(src.counts)) errs.push(`counts: expected { [bucket]: number }, got ${typeof src.counts}.`);
  return { ok: !errs.length, errors: errs };
}

/** validateSnapshot, throwing a SnapshotError listing every problem. Returns src. */
export function assertSnapshot(src) {
  const r = validateSnapshot(src);
  if (!r.ok) throw new SnapshotError(r.errors);
  return src;
}
