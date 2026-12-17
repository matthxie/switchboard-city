// Switchboard adapter: Switchboard (team session roster) data -> a village SnapshotView. Pure.
// One island per engineer, one agent per session. See README.md for the mapping.
import { toSnapshotView } from '../../contract/index.js';

const VERSION = '0.2.0';   // 0.2: per-engineer worlds (input.worlds, session.world -> project.world)
// bucket per status; live:false puts a sleeping session indoors. `needs` is the "needs you" marker.
const STATUS = {
  working: { bucket: 'building' },
  needs_human: { bucket: 'waiting', needs: true },
  idle: { bucket: 'resting' },
  sleeping: { bucket: 'resting', live: false },
};
// The "needs you" marker: prompt 'question' (render/overlay/badges.js reads `prompt`, engine/mod/input.js turns it into
// `needs`) plus severity 'attention' (contract/types.js). The bucket stays 'waiting'.
const NEEDS_MARKER = { prompt: 'question', severity: 'attention' };

/** A stable agent id from the engineer handle and the session handle. */
export const agentId = (engineerHandle, handle) => `sb:${engineerHandle}:${handle}`;

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const str = (v, path, errs) => { if (typeof v !== 'string' || !v) { errs.push(`${path}: expected a non-empty string, got ${JSON.stringify(v)}.`); return false; } return true; };

function beatMs(v, path, errs) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') { const t = Date.parse(v); if (Number.isFinite(t)) return t; }
  errs.push(`${path}: expected an ISO date string or a number of ms, got ${JSON.stringify(v)}.`);
  return undefined;
}

// Checks the Switchboard input and returns the first error line list. Messages say what to fix.
function check(input) {
  const errs = [];
  if (!isObj(input)) return [`input: expected { sessions: [...], exchanges?: [...], worlds?: {...} }, got ${input === null ? 'null' : typeof input}.`];
  if (!Array.isArray(input.sessions)) return [`sessions: expected an array of sessions, got ${typeof input.sessions}. Send [] when there are none.`];
  input.sessions.forEach((s, i) => {
    const p = `sessions[${i}]`;
    if (!isObj(s)) { errs.push(`${p}: expected an object, got ${typeof s}.`); return; }
    str(s.engineerHandle, `${p}.engineerHandle`, errs);
    str(s.handle, `${p}.handle`, errs);
    if (!Object.hasOwn(STATUS, s.status)) errs.push(`${p}.status: expected one of ${Object.keys(STATUS).join(', ')}, got ${JSON.stringify(s.status)}.`);
    beatMs(s.lastHeartbeat, `${p}.lastHeartbeat`, errs);
    if (s.world !== undefined && s.world !== null) str(s.world, `${p}.world`, errs);
  });
  if (input.worlds !== undefined && input.worlds !== null) {
    if (!isObj(input.worlds)) errs.push(`worlds: expected { [engineerHandle]: worldId }, e.g. { "ana": "agentville.dusk" }, got ${Array.isArray(input.worlds) ? 'an array' : typeof input.worlds}. Leave it out to draw every island with the village's world.`);
    else for (const [k, v] of Object.entries(input.worlds)) str(v, `worlds[${JSON.stringify(k)}]`, errs);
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

/** The world an engineer's island is drawn with (looks only): input.worlds[engineer], else the first of their sessions
 *  that names one (session.world), else none (the village's world). */
function worldOf(input, engineer) {
  const w = input.worlds && Object.hasOwn(input.worlds, engineer) ? input.worlds[engineer] : null;
  return w || input.sessions.find(s => s.engineerHandle === engineer && typeof s.world === 'string' && s.world)?.world || null;
}

/**
 * @param {{ sessions: object[], exchanges?: object[], worlds?: Record<string, string>, now?: number }} input
 * @param {{ now?: number }} [opts]
 */
export function toSnapshot(input, opts = {}) {
  const errs = check(input);
  if (errs.length) throw new Error(`invalid Switchboard input:\n  - ${errs.join('\n  - ')}`);
  const find = resolver(input.sessions);
  const asked = new Set((input.exchanges || []).map(x => find(x.to)).filter(Boolean));
  const projects = [];
  const agents = input.sessions.map((s, i) => {
    const st = STATUS[s.status], id = agentId(s.engineerHandle, s.handle);
    if (!projects.some(p => p.name === s.engineerHandle)) {
      const world = worldOf(input, s.engineerHandle);
      projects.push({ name: s.engineerHandle, prs: [], ...(world ? { world } : {}) });
    }
    const a = { id, name: s.handle, project: s.engineerHandle, bucket: st.bucket, lastActivityAt: beatMs(s.lastHeartbeat, `sessions[${i}].lastHeartbeat`, []) };
    if (st.live === false) a.live = false;
    if (st.needs || asked.has(id)) Object.assign(a, NEEDS_MARKER);
    return a;
  });
  const source = { agents, projects, dock: null };
  const now = opts.now ?? input.now;   // without either, the contract falls back to the host clock
  if (now !== undefined) source.now = now;
  return toSnapshotView(source, { now });
}

export default { id: 'switchboard', version: VERSION, toSnapshot };
