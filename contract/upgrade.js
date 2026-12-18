// Compat shim: any accepted input -> a SnapshotView of the current contract version. Accepted today (v1):
//   - a SnapshotView (makeView output, recognised by its byId Map): returned as is, stamped with v when missing;
//   - a SnapshotSource: Agentville's /api/agents payload as it is sent, a frozen fixture ({ v: 1, now, agents, ... }),
//     or an adapter's output. Checked by validateSnapshot, then built by makeView.
// A future v2 adds its v1 -> v2 step here, so v1 inputs keep working (CONTRIBUTING.md, "Contract changes").
import { SNAPSHOT_VERSION } from './version.js';
import { assertSnapshot, SnapshotError } from './validate.js';
import { makeView } from './snapshot.js';

/** True for a SnapshotView (built by makeView), false for a plain SnapshotSource. */
export const isView = x => !!x && typeof x === 'object' && x.byId instanceof Map && Array.isArray(x.agents) && Array.isArray(x.quiet);

/**
 * @param {import('./types.js').SnapshotSource | import('./types.js').SnapshotView} input
 * @param {{ now?: number, selected?: string|null, demo?: boolean }} [opts] now: the host clock when the input has none
 * @returns {import('./types.js').SnapshotView}
 * @throws {import('./validate.js').SnapshotError} when a plain input is not a valid SnapshotSource, or a view is from a
 *   newer contract major than this package reads
 */
export function toSnapshotView(input, opts = {}) {
  if (isView(input)) {
    if (typeof input.v === 'number' && input.v > SNAPSHOT_VERSION)
      throw new SnapshotError([`v: the view is contract v${input.v}, this package reads up to v${SNAPSHOT_VERSION}. Upgrade the village package, or build the view with this package's makeView.`]);
    return input.v === SNAPSHOT_VERSION ? input : { ...input, v: SNAPSHOT_VERSION };
  }
  assertSnapshot(input);
  return makeView(input, { ...opts, now: input.now ?? opts.now, demo: input.demo ?? opts.demo ?? false });
}
