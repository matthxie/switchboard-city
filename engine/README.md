# engine

Layout, navigation, simulation and the mod API. Pure and deterministic: no DOM, no wall clock in a world's hooks;
random draws come from seeded streams (`core/rng.js`, `ctx.rng`).

- Public entry for other areas: `engine/index.js`. Public entry for worlds: `engine/mod/public.js` (`#agentville/mod`).
- `core/` grid, coords, objects, rng; `world/` the world build (rules, lots, roads, sites, venues, persist);
  `nav/` A* and the road graph; `sim/` actors and behaviours; `mod/` the mod API, registry (`registerWorlds`) and input.
- Design: Agentville's `docs/village-engine-v2.md`. Mod rules: [tools/README.md](../tools/README.md) (boundary lint).

Test only this area: `npm test -- engine`.
