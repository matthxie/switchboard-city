// Template adapter. `npm run new -- adapter <id>` copies this folder and writes your id in place of the template id.
// fixtures/sample.json is a sample input: `npm run plugin -- check adapter <id>` and `npm run preview -- adapter <id>` run on it.
// Pure: same input, same output. Take `now` as an argument; do not read the clock or use Math.random.
import { toSnapshotView } from '../../contract/index.js';

/**
 * @param {{ items: Array<{ id: string, name?: string, group?: string, busy?: boolean }> }} input   your product's data
 * @param {{ now?: number }} [opts]
 */
export function toSnapshot(input, opts = {}) {
  if (!input || !Array.isArray(input.items)) throw new Error('__ID__ adapter: input.items must be an array. Send { items: [] } when there is nothing.');
  const agents = input.items.map(it => ({
    id: it.id,
    name: it.name ?? it.id,
    project: it.group ?? '—',
    bucket: it.busy ? 'building' : 'resting',
  }));
  return toSnapshotView({ agents, dock: null }, { now: opts.now });
}

export default { id: '__ID__', version: '0.1.0', toSnapshot };
