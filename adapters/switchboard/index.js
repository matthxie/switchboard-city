// Switchboard adapter: Switchboard (team session roster) data -> a village SnapshotView. Pure.
// One neighbourhood per engineer (or, with opts.islands, one island each), one agent per session. See README.md.
import { toSnapshotView } from '../../contract/index.js';

const VERSION = '0.6.0';   // 0.2: per-engineer worlds (input.worlds, session.world -> project.world); 0.3: opts.onWarning; 0.4: needsYou; 0.5: opts.islands
// 0.6: input.islands (island name -> project.label, island world) and input.prs (open PRs as ships at the engineer's own jetty)
/** Ships drawn per engineer at most (the jetty's berths: its pier and two rows at anchor; the host reads 20 open PRs a
 *  person); further open PRs are not drawn. */
export const MAX_SHIPS = 20;
const PR_STATES = ['open', 'merged'];
// bucket per status. `needs` is the "needs you" marker. live:false marks a sleeping session as not running; the village
// draws it the same as idle (only a pinned agent's live:false changes its look, contract/rules.js stoppedNote).
const STATUS = {
  working: { bucket: 'building' },
  needs_human: { bucket: 'waiting', needs: true },
  idle: { bucket: 'resting' },
  sleeping: { bucket: 'resting', live: false },
};
// The "needs you" marker: prompt 'question' (render/overlay/badges.js reads `prompt`, engine/mod/input.js turns it into
// `needs`) plus severity 'attention' (contract/types.js). The bucket stays 'waiting'.
// needsYou (contract 1.2) gives it a badge of its own (render/overlay/badges.js), unlike plain waiting.
const NEEDS_MARKER = { prompt: 'question', severity: 'attention', needsYou: true };

/** A stable agent id from the engineer handle and the session handle. */
export const agentId = (engineerHandle, handle) => `sb:${engineerHandle}:${handle}`;

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (v, path, errs) => { if (typeof v !== 'string' || !v) { errs.push(`${path}: expected a non-empty string, got ${JSON.stringify(v)}.`); return false; } return true; };

// A bad heartbeat or an unknown status draws the session as idle with lastActivityAt 0 and gives a warning, so one bad
// session never blanks the whole roster. Warnings go to opts.onWarning(message) when given.
function beatMs(v, path, warn) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') { const t = Date.parse(v); if (Number.isFinite(t)) return t; }
  warn(`${path}: expected an ISO date string or a number of ms, got ${JSON.stringify(v)}. Drawn as 0 (no activity).`);
  return 0;
}

function statusOf(v, path, warn) {
  if (Object.hasOwn(STATUS, v)) return STATUS[v];
  warn(`${path}: expected one of ${Object.keys(STATUS).join(', ')}, got ${JSON.stringify(v)}. Drawn as idle (resting).`);
  return STATUS.idle;
}

// Checks the shape the adapter cannot draw without (the error lines; messages say what to fix). status and lastHeartbeat
// are not checked here: statusOf and beatMs fall back and warn.
function check(input) {
  const errs = [];
  if (!isObj(input)) return [`input: expected { sessions: [...], exchanges?: [...], worlds?: {...}, islands?: {...}, prs?: {...} }, got ${input === null ? 'null' : typeof input}.`];
  if (!Array.isArray(input.sessions)) return [`sessions: expected an array of sessions, got ${typeof input.sessions}. Send [] when there are none.`];
  input.sessions.forEach((s, i) => {
    const p = `sessions[${i}]`;
    if (!isObj(s)) { errs.push(`${p}: expected an object, got ${typeof s}.`); return; }
    str(s.engineerHandle, `${p}.engineerHandle`, errs);
    str(s.handle, `${p}.handle`, errs);
    if (s.world !== undefined && s.world !== null) str(s.world, `${p}.world`, errs);
  });
  if (input.worlds !== undefined && input.worlds !== null) {
    if (!isObj(input.worlds)) errs.push(`worlds: expected { [engineerHandle]: worldId }, e.g. { "ana": "agentville.dusk" }, got ${Array.isArray(input.worlds) ? 'an array' : typeof input.worlds}. Leave it out to draw every island with the village's world.`);
    else for (const [k, v] of Object.entries(input.worlds)) str(v, `worlds[${JSON.stringify(k)}]`, errs);
  }
  if (input.islands !== undefined && input.islands !== null) {
    if (!isObj(input.islands)) errs.push(`islands: expected { [engineerHandle]: { name?, world? } }, e.g. { "ana": { "name": "Ana's Rock" } }, got ${Array.isArray(input.islands) ? 'an array' : typeof input.islands}. Leave it out for none.`);
    else for (const [k, v] of Object.entries(input.islands)) {
      const p = `islands[${JSON.stringify(k)}]`;
      if (!isObj(v)) { errs.push(`${p}: expected { name?, world? }, got ${v === null ? 'null' : Array.isArray(v) ? 'an array' : typeof v}.`); continue; }
      if (v.name !== undefined && v.name !== null && typeof v.name !== 'string') errs.push(`${p}.name: expected a string, got ${typeof v.name}. Leave it out to show the handle.`);
      if (v.world !== undefined && v.world !== null) str(v.world, `${p}.world`, errs);
    }
  }
  if (input.prs !== undefined && input.prs !== null) {
    if (!isObj(input.prs)) errs.push(`prs: expected { [engineerHandle]: [{ id, title?, state? }] }, got ${Array.isArray(input.prs) ? 'an array' : typeof input.prs}. Leave it out for none.`);
    else for (const [k, v] of Object.entries(input.prs)) {
      if (!Array.isArray(v)) errs.push(`prs[${JSON.stringify(k)}]: expected an array of { id, title?, state? }, got ${v === null ? 'null' : typeof v}. Send [] for none.`);
      else v.forEach((x, i) => { if (!isObj(x)) errs.push(`prs[${JSON.stringify(k)}][${i}]: expected { id, title?, state? }, got ${x === null ? 'null' : typeof x}.`); });
    }
  }
  if (input.exchanges !== undefined && !Array.isArray(input.exchanges)) errs.push(`exchanges: expected an array, got ${typeof input.exchanges}. Leave it out for none.`);
  else (input.exchanges || []).forEach((x, i) => {
    if (!isObj(x)) errs.push(`exchanges[${i}]: expected { id, from, to }, got ${typeof x}.`);
    else { str(x.from, `exchanges[${i}].from`, errs); str(x.to, `exchanges[${i}].to`, errs); }
  });
  return errs;
}

// Resolves an exchange end (a session handle, or "engineer:handle") to an agent id, or null when the session is gone.
function resolver(sessions) {
  const byId = new Map(), byHandle = new Map();
  for (const s of sessions) {
    const id = agentId(s.engineerHandle, s.handle);
    byId.set(`${s.engineerHandle}:${s.handle}`, id);
    byHandle.set(s.handle, [...(byHandle.get(s.handle) || []), id]);
  }
  return ref => {
    if (byId.has(ref)) return byId.get(ref);
    const ids = byHandle.get(ref) || [];
    if (ids.length > 1) throw new Error(`exchange: session handle "${ref}" matches ${ids.length} engineers. Write it as "<engineerHandle>:${ref}".`);
    return ids[0] ?? null;
  };
}

/** Pending exchanges as agent-id pairs; ends that match no session are dropped. */
export function trafficEdges(input) {
  const errs = check(input);
  if (errs.length) throw new Error(`invalid Switchboard input:\n  - ${errs.join('\n  - ')}`);
  const find = resolver(input.sessions);
  return (input.exchanges || []).map(x => ({ from: find(x.from), to: find(x.to) })).filter(e => e.from && e.to);
}

const islandOf = (input, engineer) => (isObj(input.islands) && Object.hasOwn(input.islands, engineer) ? input.islands[engineer] : null);

/** The world an engineer's island is drawn with (looks only): input.worlds[engineer], else input.islands[engineer].world
 *  (their island file), else the first of their sessions that names one (session.world), else none (the village's world). */
function worldOf(input, engineer) {
  const w = input.worlds && Object.hasOwn(input.worlds, engineer) ? input.worlds[engineer] : null;
  return w || islandOf(input, engineer)?.world
    || input.sessions.find(s => s.engineerHandle === engineer && typeof s.world === 'string' && s.world)?.world || null;
}

/** A PR number: a positive integer, or a string of digits. null otherwise. */
const prNumber = id => (typeof id === 'number' && Number.isInteger(id) && id > 0 && id < 1e9 ? id
  : typeof id === 'string' && /^\d{1,9}$/.test(id) && +id > 0 ? +id : null);

/** input.prs as the snapshot's PR venue (contract Dock): each engineer's open PRs as `loading` (a ship at their island's
 *  jetty; the first MAX_SHIPS in the order given), merged ones as `sailed` (not drawn; a ship that was open sails away).
 *  An entry names the engineer's first session (`agentId`), which is how the contract puts the PR in that project.
 *  Titles are not passed: no free text reaches the village. null when there is nothing to draw. */
function dockOf(input, warn) {
  if (!isObj(input.prs)) return null;
  const firstAgent = new Map();
  for (const s of input.sessions) if (!firstAgent.has(s.engineerHandle)) firstAgent.set(s.engineerHandle, agentId(s.engineerHandle, s.handle));
  const loading = [], sailed = [];
  for (const [engineer, list] of Object.entries(input.prs)) {
    const at = firstAgent.get(engineer);
    if (!at) { if (list.length) warn(`prs[${JSON.stringify(engineer)}]: no session of this engineer in the roster. Their PRs are not drawn.`); continue; }
    const seen = new Set();
    let open = 0, merged = 0;
    list.forEach((x, i) => {
      const p = `prs[${JSON.stringify(engineer)}][${i}]`, n = prNumber(x.id);
      if (n == null) { warn(`${p}.id: expected a PR number (a positive integer or a string of digits), got ${JSON.stringify(x.id)?.slice(0, 40)}. Not drawn.`); return; }
      const state = x.state ?? 'open';
      if (!PR_STATES.includes(state)) { warn(`${p}.state: expected 'open' or 'merged', got ${JSON.stringify(state)?.slice(0, 40)}. Not drawn.`); return; }
      if (seen.has(n)) return;
      seen.add(n);
      if (state === 'open' && open++ < MAX_SHIPS) loading.push({ id: n, agentId: at });
      else if (state === 'merged' && merged++ < MAX_SHIPS) sailed.push({ id: n, agentId: at });
    });
  }
  return loading.length || sailed.length ? { loading, sailed } : null;
}

/**
 * @param {{ sessions: object[], exchanges?: object[], worlds?: Record<string, string>,
 *   islands?: Record<string, { name?: string, world?: string }>,
 *   prs?: Record<string, Array<{ id: number|string, title?: string, state?: 'open'|'merged' }>>, now?: number }} input
 *   islands: from the island files (islands/<handle>.json): name is the island's sign, world its look. prs: each
 *   engineer's open and recently merged PRs; open ones are ships at their island's jetty (at most MAX_SHIPS each)
 * @param {{ now?: number, onWarning?: (message: string) => void, islands?: boolean }} [opts] onWarning: called once per
 *   field that was drawn with a fallback (unknown status, bad lastHeartbeat, a PR that cannot be drawn). islands: true draws every engineer on
 *   an island of their own, with sea between (snapshot `layout: 'apart'`, contract 1.3); default false (one shared island)
 */
export function toSnapshot(input, opts = {}) {
  const errs = check(input);
  if (errs.length) throw new Error(`invalid Switchboard input:\n  - ${errs.join('\n  - ')}`);
  const warn = typeof opts.onWarning === 'function' ? opts.onWarning : () => {};
  const find = resolver(input.sessions);
  const asked = new Set((input.exchanges || []).map(x => find(x.to)).filter(Boolean));
  const projects = [];
  const agents = input.sessions.map((s, i) => {
    const st = statusOf(s.status, `sessions[${i}].status`, warn), id = agentId(s.engineerHandle, s.handle);
    if (!projects.some(p => p.name === s.engineerHandle)) {
      const world = worldOf(input, s.engineerHandle), label = islandOf(input, s.engineerHandle)?.name;
      // label: the island's display name (contract 1.3); the project name stays the handle, the stable key
      projects.push({ name: s.engineerHandle, prs: [], ...(world ? { world } : {}), ...(typeof label === 'string' && label.trim() ? { label } : {}) });
    }
    const a = { id, name: s.handle, shortName: s.handle, project: s.engineerHandle, bucket: st.bucket, lastActivityAt: beatMs(s.lastHeartbeat, `sessions[${i}].lastHeartbeat`, warn) };
    if (st.live === false) a.live = false;
    if (st.needs || asked.has(id)) Object.assign(a, NEEDS_MARKER);
    return a;
  });
  const source = { agents, projects, dock: dockOf(input, warn) };
  if (opts.islands === true) {
    source.layout = 'apart';
    // contract 1.4: every island file is a place, with or without a session today; the engine keeps a slot for each, so
    // an island does not move when someone else's sessions come or go (engine world/apart.js placePlots)
    const places = Object.keys(input.islands || {}).filter(Boolean).sort();
    if (places.length) source.places = places;
  }
  const now = opts.now ?? input.now;   // without either, the contract falls back to the host clock
  if (now !== undefined) source.now = now;
  return toSnapshotView(source, { now });
}

export default { id: 'switchboard', version: VERSION, toSnapshot };
