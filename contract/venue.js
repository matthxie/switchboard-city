// The PR venue part of the snapshot contract: SnapshotView.dock as WorldInput PRs, and the names a host needs to treat
// venue hits. Kept outside engine/ and render/ because it names the dock (the world-word ratchet).
export { dockPrs as venuePrs, dockParams as venueParams, dockHref as venueHref } from './dock.js';
/** Hit kinds that belong to the PR venue (a host may open its own PR panel for them). */
export const PANEL_HIT_KINDS = new Set(['dock', 'ship']);
/** Actor kind of the people who carry loads between a berth and the yard (the world's ambient behaviour of this name). */
export const CARRIER_KIND = 'porter';
