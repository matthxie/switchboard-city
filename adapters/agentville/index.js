// Agentville adapter: Agentville's GET /api/agents payload -> a village SnapshotView. Pure.
// It does what Agentville's main.js does with a payload: ingest() keeps the agents the list shows (hidden ones only with
// "Show hidden agents"), and toView(S) builds the view from them, with every agent the server sent kept for parent lookups.
import { toSnapshotView } from '../../contract/index.js';

const VERSION = '0.1.0';

/**
 * @param {{ agents?: object[], projects?: object[], dock?: object|null, counts?: object }|null} payload
 *   the /api/agents response as the server sends it (other fields are ignored); null before the first poll
 * @param {{ showHidden?: boolean, hideQuiet?: boolean, reduceMotion?: boolean, selected?: string|null, now?: number }} [opts]
 *   showHidden: keep agents the server marks hidden; hideQuiet: leave out quiet projects (the selected agent's project
 *   stays); now: the clock for quiet checks (default: the host clock)
 */
export function toSnapshot(payload, opts = {}) {
  const { showHidden = false, hideQuiet = false, reduceMotion = false, selected = null, now } = opts;
  const everyone = Array.isArray(payload?.agents) ? payload.agents : [];
  const source = {
    agents: everyone.filter(a => showHidden || !a.hidden),
    everyone,
    projects: payload?.projects || [],
    dock: payload?.dock || null,
    hideQuiet: !!hideQuiet,
    reduceMotion: !!reduceMotion,
  };
  if (payload?.counts !== undefined) source.counts = payload.counts;
  return toSnapshotView(source, { selected, now });
}

export default { id: 'agentville', version: VERSION, toSnapshot };
