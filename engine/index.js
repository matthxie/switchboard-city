// Public entry of the engine core: layout, nav, sim and the mod API (pure, deterministic; no DOM).
// Other areas import the engine only through this file (tools/boundary-lint.mjs). Worlds use '#agentville/mod' instead.
// Exports are additive within a major version.
export { DEFAULT_PALETTE, distinctAccents, distinctPicks } from './core/accent-picks.js';
export { toScreen, toTile } from './core/coords.js';
export { COST_BLOCKED, EDGE, LAYOUT_GROUND } from './core/grid.js';
export { hash } from './core/rng.js';
export { drainSliced, drainSync } from './core/slices.js';
export { API_VERSION, DOLL_SIZE } from './mod/api.js';
export * as ARTVIEW from './mod/art-view.js';
export { createInputReuse, toWorldInput } from './mod/input.js';
export { DEFAULT_MOD, listMods, modCtx, resolveMod, registerWorlds, registryLint, skinFor, worldSkin, worldTints } from './mod/registry.js';
export { createNav } from './nav/index.js';
export { ANIMS } from './sim/actor.js';
export * as ACTOR from './sim/actor.js';
export { createSim } from './sim/world-sim.js';
export { createBuildCache } from './world/cache.js';
export { loadSalt, loadWorld, saveWorld } from './world/persist.js';
export { cityCapOf } from './world/prune.js';
export { createRulesMemo } from './world/rules-memo.js';
export { venueAssignments, venueSig } from './world/venue.js';
export { worldSteps } from './world/world-steps.js';
