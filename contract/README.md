# contract

The snapshot contract: what a host or an adapter gives the village. Bottom layer: imports nothing outside `contract/`.

- Public entry: `contract/index.js`. Types: `types.js`. Version: `version.js` (`SNAPSHOT_VERSION`, `SNAPSHOT_MINOR`,
  `CONTRACT_VERSION`).
- `validateSnapshot` / `assertSnapshot` (`validate.js`): the boundary check, with errors that name the path and the fix.
- `toSnapshotView` (`upgrade.js`): any accepted input to a SnapshotView of the current version (the compat shim).
- `makeView` (`snapshot.js`): SnapshotSource to SnapshotView (quiet projects, the selected agent's project kept).
  `toView(S)` stays for Agentville.
- `rules.js` (pinned, folds, stoppedNote), `quiet.js` (which projects show), `dock.js` / `venue.js` (the PR venue part).

Test only this area: `npm test -- contract`. Changing it: see "Contract changes" in [CONTRIBUTING.md](../CONTRIBUTING.md).
