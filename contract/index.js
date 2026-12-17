// Public entry of the snapshot contract: the shape hosts and adapters give the village, its version, the boundary
// validator and the compat shim. Pure (no DOM, no clock unless the caller omits `now`). Bottom layer: imports nothing
// outside contract/. Types: contract/types.js.
export { SNAPSHOT_VERSION, SNAPSHOT_MINOR, CONTRACT_VERSION } from './version.js';
export { validateSnapshot, assertSnapshot, SnapshotError } from './validate.js';
export { toSnapshotView, isView } from './upgrade.js';
export { makeView, toView, viewFromFixture, copyAgentFields, AGENT_FIELDS } from './snapshot.js';
export { pinned, folds, stoppedNote } from './rules.js';
export { visibleProjects, QUIET_MS, QUIET_FALLBACK } from './quiet.js';
export { dockPrs, dockParams, dockHref, prNumberOf, projectOf } from './dock.js';
export { venuePrs, venueParams, venueHref, PANEL_HIT_KINDS, CARRIER_KIND } from './venue.js';
