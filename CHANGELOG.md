# Changelog

Semver. Hosts pin a tag. Contract and mod API changes name their version bump and compat test.

## 0.1.15

Two fingers on a touchscreen zoom the village, and Frost has one sea. Goldens: none re-pinned.

- Two fingers zoom round their middle and pan with it: one level for every 1.5 times on the classic steps, smoothly on a
  `zooms` ladder. A pinch selects nothing and opens no menu. What Safari and a trackpad send for a pinch is not counted a
  second time. The host's canvas needs `touch-action: none`, as for a drag with one finger.
- World `agentville.frost`: the sea round the map has the colour of the island's own water. It was darker, so the edge of
  the map showed as a large pale diamond.

## 0.1.14

A village no longer stays without its pictures after one lost request. Goldens: none re-pinned.

- The building art (`render/art-classic`) comes with the package's own code. It was asked for by a late `import()`, once
  and without a limit: when that request hung, failed, or met a host updated since the page opened, no building was ever
  drawn. A bundler now puts it in the chunk that holds the village.
- A people or animal sheet gets three tries, 1 and 4 seconds apart, of at most 10 seconds each. A try given up is
  cancelled, so hanging sheets no longer hold the browser's few connections to the host.
- Known: three goldens (`busy-map`, `harbour-6-map`, `harbour-6-town`) are out of date since the harbour changed. This
  release draws all 26 pictures byte for byte as 0.1.13 does.

## 0.1.13

No rail-like lines in the harbour. Goldens: none re-pinned.

- `track` is now a cobbled cart lane (staggered cobbles and edge stones, no wheel ruts). Its `v` parameter is gone.
- Tier 7: the cargo yard has the cart lane with horse-drawn `drays` in place of the mine-cart line.
- The shipyard `slipway` is a solid planked ramp: its sleepers and paired launching ways read as a track.
- Removed engine prop `minecarts` (not used elsewhere).

## 0.1.12

The port of 0.1.11 re-themed for the fantasy world: the same layout, site rect, berth counts, berth assignment and
vehicle routes, but late-medieval and renaissance craft with a light touch of magic instead of the industrial age.
Goldens: none re-pinned (tiers 1-4 and the layout are unchanged).

- Tier 5: treadwheel cranes (`treadcrane`) at the pier roots, a cistern, a heap of barrels, sacks and crates
  (`goodsheap`), beside the customs house and bonded warehouses.
- Tier 6: stone jib cranes (`jibcrane`) on the piers and the wharf, half-timbered guild warehouses (`bondstore`
  variants 3-5), a wagon road with parked drays (`track`, `drays`), cargo lots and great casks (`cargolot`, `cask`);
  the pad west of the basin is a shipyard: a slipway with a hull on the stocks, a rope walk, timber stacks, a saw pit.
  Ox carts (`oxcart`) run to the wharf and the shipyard.
- Tier 7: a grand merchant port: rune-lit lifting cranes (`runecrane`) over every other south wharf berth with lantern
  posts between, a cargo yard of coloured lots of crates, bales and barrels, a mine-cart line (`track` v1,
  `minecarts`), great casks, the guild exchange with its tower (`exchange`), lantern and orb posts (`lightorb`), cargo
  golems (`golem`) between the lots and the cranes. The tier-7 apron is flagstone.
- Brigs at a wharf berth are galleons (`galleon`), drawn at 0.72 scale (a 52 px hull, about 63 px overall) so
  neighbours 5 tiles apart have clear water between them; berth counts are unchanged.
- Night: the port's light is warm lantern pools; orb posts add only a small arcane-blue glint, rune cranes cast none.
- Removed engine props (0.1.11, not used elsewhere): steamcrane, portalcrane, quaygantry, floodmast, watertower,
  coalheap, tank, boxes, rails, wagons, lorry, straddle, feeder. A `cart` actor's `model` may now be cart, oxcart, golem.

## 0.1.11

The harbour grows into a port: each tier from 5 is a step of technology and density, not only a bigger harbour. Goldens:
none re-pinned (layout pins, world fingerprints and skin digests are unchanged; the fixtures' bounds already reach past
the new site). The harbour site rect now starts 46 tiles west of the cove's pier column so the tier-7 terminal fits; it
still does not depend on the level, so the village never moves. The classic layout reference (test support) follows that
rect. Tiers 1-4 plan exactly as before.

- Tier 5 (21-30 loading, agentville.fantasy `venues.js` `develop`): stone piers, steam cranes, a customs house, bonded
  warehouses, a water tower, a coal heap and crate stacks in the cove clearing behind the quay; hand carts on the quay.
- Tier 6 (31-45): steel portal cranes, a rail siding with wagons, container stacks and fuel tanks behind the quay; the
  south breakwater becomes a paved wharf (wharf berths `w<n>`, one big ship each) with transit sheds and portal cranes;
  a tank farm, coal yard and siding on a pad reclaimed west of the basin; lorries out along the causeway.
- Tier 7 (46+): a container terminal over open water: quay gantries along a long straight wharf, a container yard with
  railhead and container wagons, floodlight masts (white pools at night), straddle carriers between the blocks and the
  gantries. Brigs at a wharf berth are drawn as container feeders. Berths: 50 pier at tier 5; 60 pier + 7 wharf at 6;
  60 pier + 15 wharf at 7 (south and west faces).
- New engine props (every world can draw them): apron, rails, wagons, boxes, tank, bondstore, customs, watertower,
  coalheap, floodmast, steamcrane, portalcrane, quaygantry, lorry, straddle, feeder; `pier` variants 4-7 are stone.
  The renderer draws a `cart` actor as its `model` when that is one of cart, lorry, straddle (per heading).
- Fix: ships at anchor stayed there when the harbour grew, leaving new pier berths empty (`assign` kept anchor berths).
  Now only pier and wharf berths are kept; a ship at anchor comes in as soon as a berth it fits is free, and a ship that
  still has to wait keeps its own anchor berth.

## 0.1.10

Bigger harbours for a busy fleet. Goldens: the fantasy layout pins and world fingerprints change on purpose (the harbour
site reaches further out to sea); objects, sig, lint and every look digest are unchanged.

- Harbour tiers 5-7 (agentville.fantasy `venues.js`): tier by PRs loading is now 1-3, 4-7, 8-12, 13-20, 21-30, 31-45,
  46+ (was 13+ for tier 4, the top). From tier 5 the five piers lengthen (5, 6, then 8 berths a side against tier 4's
  3: 50, 60 and 80 pier berths) and the basin, breakwater, lighthouse and anchorage move out to sea with them. The cove
  is not widened, so the village never moves. Tiers 5-7 come from the load alone; the lifetime floor still tops out
  at tier 4, and a big harbour shrinks back after the usual ten minutes of needing less.
- Venue level packing: tiers 1-4 pack as before (`tier + 4 * (rank - 1)`, 1..20), so a saved level keeps its meaning;
  tiers 5-7 pack above them (`20 + 5 * (tier - 5) + rank`, 21..35, within `LEVEL_MAX`).
- `DOCK_REACH` 24 -> 39 (`layout/dock.js`): the harbour venue's rect and the bounds `dockShore` grows to now hold the
  tier-7 harbour's breakwater, anchorage, buoys and offing.
- Brigs: with every pier head taken, a new brig lies along any free pair of pier berths before it goes to anchor
  (classic dock-art also lays a brig along any free run), so the long piers are used.

## 0.1.9

The `switchboard-islands` goldens change on purpose (organic coasts, permanent slots, the monorail's stop timetable);
the others are unchanged.

- Permanent island slots (contract 1.4, `SNAPSHOT_MINOR` 4, compat test `compat/places.test.mjs`). The archipelago
  has a fixed set of 320 blue-noise slots, the same on every Mac (`plotSlots` in `apart.js`, integer maths only). A
  handle's home is one of the 8 slots nearest the middle, hashed from its name; it takes the first free slot in
  distance order from there (`slotOrder`). The snapshot may carry `places` (layout `apart` only): the names that own
  a slot for good. They are placed first, in name order, so a join or a leave never moves a known place. Names on
  show that are not places take the free slots after them, in name order. The Switchboard adapter sends the handles
  with an island file as `places`. The fit frames only the occupied slots.
- Organic coasts (agentville.fantasy `layout/islands.js`): a domain-warped noise outline round the core, seeded by the
  name and plot, with bays, headlands, coves, islets and rocks; beaches of varying width, then bands of shallows and
  coastal sea (terrain codes 12-15). The town, the port and the jetty keep a clear zone, and the harbour front is a
  straight quay edge. Tile corners are smoothed by corner heights (`ground.js`; `render/ground.js` passes the
  diagonal neighbours and a `mod.ground.exact` hook). Cyberpunk coasts are riprap, with a seawall at the harbour
  front only. The coast is baked once with the static ground: 20 islands bake in about 2.2 s (was 1.2 s).
- Smoother monorail. Movers run on their own clock between ambient frames (`createVillage({ moverFps })`,
  `setMoverFps`): a movers-only frame redraws just the rects the cars leave and reach (`renderer.moverDirty`), and
  only while a car is in view. A loop train with `stops` brakes into each station over 2 tiles at a half-cosine rate,
  dwells, and pulls away (`runDist` in `art-kit.js`); cars keep their arc-length gap, take 32 headings, and land on
  whole device px. The Mac app's View > Motion menu sets the rate: Smooth 60, Balanced 30 (default), Battery Saver 0
  (ambient frames only). The rate is 0 when the window is not key or the app is behind another; a hidden or occluded
  window draws nothing, as before. `scity do motion smooth|balanced|battery|<0-60>`; `scity state` shows `motion`
  and `moverFps`.

## 0.1.8

The fantasy and Agentville goldens are unchanged; the `switchboard-islands` goldens change on purpose (fixed plots,
wider sea).

- Every island stands on a fixed plot. `rules.layout.apart.plot: [w, h]` and `fringe` (engine `apart.js`) give every
  settlement the same area whatever its size; agentville.fantasy uses 104x72 tiles with a 12-tile fringe
  (`ISLAND_PLOT`, `ISLAND_FRINGE`). The town grows centred inside the core (the plot less the fringe), and the fringe
  is countryside and beach. The coast is drawn round the core, seeded by the name (`islands.js`), and the jetty leaves
  from the core's south edge down a 2-wide road from the ring road, so the coast and the jetty do not change as
  sessions come and go. The small-town floor (`minLots`, 0.1.6) and the move of a grown island (`nearestCentre`,
  0.1.7) are gone; on a plot a town grows without thin growth.
- Island positions come from the handles on show only, so every Mac on the same version draws the same archipelago
  for the same roster (`placePlots` in `apart.js`). Plots sit on a staggered lattice, `SEA_GAP` (40) plus
  `SEA_GAP_SPREAD` (15) tiles apart, each nudged by up to 7 tiles drawn from its handle. A handle's home cell comes
  from a jump consistent hash over the first 1.25n cells, and handles take their places in hash order, so a join or
  a leave moves about 1.5 islands on average (measured up to 20). No placement is stored: a saved `apart` record is
  dropped on the first 0.1.8 build, and a handle that leaves keeps no reserved area.
- A town too big for its plot's core (above the default city cap) is planned fresh, then with fewer lots until it
  fits. The rules phase adds a `plot-clamp` lint; `createVillage({ onWarning })` gets each such message once, and the
  Mac app shows it with its warnings. The core holds the largest fresh town at the default cap (75x35, 58x43).
- Without a plot (agentville.base), the areas still follow the homes and keep their saved centres; when the world's
  gap grew past the gap an area was placed with (`apart.g`), the standing areas spread out once from their middle
  (`spreadOut`), and the arrangement stays.
- The fine zoom ladder goes down to 1/64 (adds 3/64, 1/32, 3/128 and 1/64; below 1x the steps still alternate 1.5x and
  4/3x). A ladder fit keeps `FIT_PAD` (32 CSS px) round the archipelago as well as its world margin. 20 islands fit a
  720x460 window at 3/128 with a level to spare.
- Far zoom stays cheap. A Map tile whose ground is all the clear colour (open sea) is not painted and is kept as an
  empty tile, so the frame's clear fill is the sea. The renderer remembers those tiles for the world and lit state and
  skips them before any signature or cache lookup. `chunkKeys` tries only the chunks a view can meet. A flat stand-in
  quad is not drawn for an open-sea chunk. Map plates keep to their town below 1/8 (their lift scales with the zoom).
- Fly to an island (zoom ladder): a click at Map zoom or a double click on an island's ground at any zoom, or the keys
  1-9 (islands in name order). The camera crosses at a level that shows both ends, then lands on the fit of the
  island (`flyTo` in `camera-ctl.js`; reduced motion jumps). An island is hit anywhere in its area.

- Ships for every islander. The Mac app's PR reader read islanders one at a time and stopped when the window hid part
  way, so the islanders later in the order got no ships and `lastPRRefreshAt` stayed unset. A round now keeps the
  people it has not read yet and goes on with them when the window shows again (`GitHub.swift`; `scity state` shows
  `prRoundLeft`). Up to 20 ships an islander (was 6): fantasy jetties have two staggered rows of 12 anchor berths, and
  an anchor slot whose hull would sit on land is left out. `scity scene` lists `ships` per handle (pr, berth, tile,
  visible).
- A cyberpunk container terminal at the quay (`art/terminal.js`): quay cranes over the berths that hold a ship, with
  power and fuel lines to the hull; container blocks in rows with lanes between them, reefer blocks with power towers
  and yard gantries; a fenced yard with a truck gate and a rail gate on the monorail freight spur; a control tower; a
  breakwater with harbour lights, a channel and buoys. A few movers (carriers, gantry trolleys, a truck) run at the
  capped frame rate and stop when the window hides. It grows with the town's tier. Hulls moor alongside the quay
  (QuaySpec `along`, engine `quay.js`) with bollards and mooring lines; nothing is drawn on the water under a hull,
  and a barge has only a faint glow, a waterline and small wake. Art kit: berth art gets its `face` and `row`, and a
  decor object marked `clear` hides the world's own trees and props under it.

## 0.1.7

Goldens unchanged.

- A standing island that grows too close to a neighbour (within half the gap) now moves the least it can: to the
  nearest centre that keeps half the gap (`nearestCentre` in `apart.js`). Before, it took a new place round the
  cluster, which could be on the far side. Islands that keep half the gap still do not move.

## 0.1.6

The fantasy and Agentville goldens are unchanged; the `switchboard-islands` goldens change on purpose (larger small
islands).

- A small island reads as a small town. The separate layout takes a floor, `rules.layout.apart.minLots` (default 0: no
  floor): a settlement with fewer homes is planned and sized as if it had that many (`rules-phase.js` raises `want`;
  `apart.js` sizes the area). agentville.fantasy sets `ISLAND_MIN_LOTS = 6`, so 1 to 8 sessions get the 6-session town
  (block 24x18, area 38x32, 10 buildings) where 1 to 3 got 16x18 and 6 buildings. Above the floor nothing changes. The
  shared layout has no floor.
- Islands stay where they are when they grow. A saved area records the gap it was spaced for (`apart.g`). It spreads
  out once when the world's gap grew past that, and otherwise moves only when it grows to within half the gap of
  another area (a newcomer still keeps the whole gap).
- Chimney smoke gives each smoking home the same number of puffs whatever is in view: the count came from the homes in
  view, so a pan that brought one in moved the others' puffs.
- The pan check allows up to 256 tie pixels at 1/2 zoom (a long diagonal coast in view), was 96.

## 0.1.5

Additive and off by default for every existing world: the fantasy and Agentville goldens are unchanged, except the
`switchboard-islands-skins` scene and the birds (below).

- Panning no longer smears or flickers. The night lightmap sat on a grid fixed to the view, so its light pools slid
  through its 4 px cells as the world moved, and their flicker stepped once per frame drawn (a drag draws at full
  rate): now the grid is fixed to the world and the flicker steps with the sim time (`lighting.draw(..., t)`). At 1/2
  and 3/4 zoom the camera translation was not snapped, so each drag frame sampled other art rows and columns of every
  sprite: now it is whole device px at every zoom (`worldToDevice`). `renderer.release()` also drops the lightmap and a
  world's emissive layer. `npm run test:visual` runs a pan check (`tools/visual/pan.check.mjs`). Goldens unchanged.
- Everything drawn for the world now moves with the camera. The V of birds was placed from the view rect, so it stayed
  fixed on screen while the world panned: the birds are now a flock field fixed to the world (`effects.js`, a V every
  `BIRD_GAP` px along rows `BIRD_LANE` px apart, flying east; a 1x view still sees about one every 40 s). Labels,
  badges, click areas and the overlays' `pointOf` used the unsnapped camera (up to 1/2 CSS px off the picture at 1/2
  and 3/4): `worldToDevice` moved to `render/camera.js`, `worldToCss(cam, { w, h, dpr })` and the renderer's hit rects
  use it, and DOM labels snap to whole device px. A zoom gesture's held frame maps through the same snapped transform,
  so a settle does not jump. Goldens: a V of birds is now in view at t = 20 in most scenes (darwin goldens updated).
- New world `matthxie.cyberpunk`: a look-only world (skin and art kit) over agentville.fantasy. Towers grow with the
  settlement's tier, homes, lot rank and distance to the centre; a container terminal, a seawall, street neon and
  hover-car traffic. It lays out tile for tile like agentville.fantasy. `islands/matt.json` uses it.
- Mod API, additive (no `API_VERSION` change): the art kit (`engine/mod/kit/art.js`, `render/art-kit.js`; FEATURES
  `art.kit`, `art.emissive`, `art.movers`): a world's own building, prop, hull, berth, decor and mover art, with
  emissive pixels over the night veil. `art` is a look-only key (a skin-and-art world keeps its parent's `layoutId`).
- Berths along a quay (FEATURES `venues.quay`): a world's `art.craft.quay = { kinds, reach, pitch, rows }`, or a
  venue definition's `quay`, places a venue's berths in a row along its land edge, one hull long, facing out; overflow
  goes to straight rows offshore. The sim uses these berths. It reads the built grid only (no random draws), so the
  layout is unchanged (`engine/world/quay.js`). agentville.fantasy declares none: its jetty is unchanged.
- Movers on lines: a mover may give `line` (float tiles) with `closed` or `shuttle` + `dwell`, `heads` (4 to 32) and
  `bank`; cars move by arc length from `frame.t`. Tile-path movers keep 4 headings. A car's glow is hidden behind towers
  drawn in front of it. The cyberpunk monorail follows the roads through the core on a smoothed line with stations
  and a spur to the port.
- Per-island ground and water: in the separate layout an island's skin now paints its shallows (water that is not the
  map's open water) and the islets and shallows within 6 tiles of its area, not only its land. Golden
  `switchboard-islands-skins` (map and town) updated: the dusk and frost islands' shallows take their skins.
- Wider sea between islands: agentville.fantasy `SEA_GAP` 5 to 8 and `SEA_GAP_SPREAD` 2 to 3 (the gaps still vary by
  name). A saved island that now stands closer than the gap to another looks for a new centre once (`apart.js`); after
  that nothing moves it. An archipelago of 20 costs about 25% more tiles; the fit still shows it whole at 3/32 (one level above the 1/16 floor) in a
  720x460 window. Goldens: every `switchboard-islands-*` scene updated (intended: the wider sea).
- Quay berths sit one tile of open water off the quay edge, with a one-tile ring of open water round each bay (the
  quay's wall face no longer covers the hull); the cyberpunk barges get a waterline, a reflection and a hover-wash.
- Line cars are sliced per 16-px strip at the front-most tile of their body there (`render/slice.js` `sliceSegment`,
  `sliceBody`; actors may give `body`), so a train draws over its own track and still sorts against towers by strip.
- Panning: the night light map is anchored to the world and its flicker follows sim time; the camera offset is whole
  device pixels at every zoom (`worldToDevice`, now in `render/camera.js`), and labels, badges, click areas, overlays
  and the gesture hold use the same rounded transform. The flying birds are a world-anchored flock (they moved with the
  screen before). New pan pixel test `tools/visual/pan.check.mjs` (run by `npm run test:visual`). Goldens: 22 scenes
  updated (intended: a V of birds is now in view in most town scenes, about 35 pixels each).
- Zoom: an optional finer ladder `FINE_ZOOMS` (1/16 to 6; every old level included), opt-in with
  `createVillage(host, { zooms: 'fine' })`; the default stays the old ladder (Agentville unchanged). Pinch and
  trackpad zoom scale continuously round the cursor, drawing the last frame scaled with no rebuild, and snap to the
  nearest level 200 ms after the gesture (one rebuild). `stepZoom`, `fitCamera` take an optional ladder;
  `nearestZoom`, `clampZoom` are new. `tools/render --zoom` accepts every ladder level.
- Host: `village.describe()` projects carry `berths` (each held berth: PR, venue, berth, tile, face) and, for a world
  with an art kit, `art` (its movers with paths in tiles, decor counts). `village.drawNow()` draws the current camera
  also while inactive (a capture of a covered view).
- macOS app: the fine ladder; View menu Zoom In, Zoom Out, Fit Town; `+`, `-`, `0` keys; `scity do zoom in|out|fit`; `scity scene`
  shows berths and movers; `scity png` draws first, so it shows the current camera when the window is covered.

## 0.1.4

Additive and off by default: a snapshot without the new field builds and draws as before (every existing golden is
unchanged), except that a project in a tinted skin now tints all of its art (golden `two-skins`, below).

- Snapshot contract 1.3.0 (`SNAPSHOT_MINOR` 3), additive: optional top-level `layout`, `'apart'` or `'shared'` (the
  default). With `'apart'` every project gets an area of its own, with open ground between areas, instead of a block
  round the shared square. The view carries `layout: 'apart'` only when it is set; a 1.2 snapshot has no `layout` in its
  view or its WorldInput. Compat: `compat/layout-apart.test.mjs` (every frozen fixture builds the same with no layout
  and with `'shared'`), `compat/skins.test.mjs` (version).
- Engine: the separate layout (`engine/world/apart.js`). Placement is seeded by the project name: a newcomer takes
  the free centre nearest the origin on a 2-tile lattice, ties broken by its name, newcomers in name order. A project
  keeps its centre once it has one (stored with its block), so nobody moves when another project joins or leaves; a
  project that leaves holds its area for `reserveMs` and comes back to it. An area is the block plus a reach that grows
  with the project's homes (4 to 7 tiles), each side 26 to 60 tiles, with 4 tiles between areas
  (`mod.rules.layout.apart` may change these). There is no shared square: it is a zero rect. Mod API (additive, no
  `API_VERSION` change): `WorldInput.layout`, `LayoutInput.apart` and each settlement's `area`.
- agentville.fantasy: with `LayoutInput.apart` each project is an island: its own land with a shore, its ring road,
  trees, and a jetty (new venue kind `jetty`: a plank pier, two bollards and a skiff) in a cove south of the town,
  with sea between the islands. No roads between islands, no shared harbour or square. The grid is the islands plus
  8 tiles of sea (3 engineers: 74x76 tiles against 84x93 for the shared town; 8 engineers: 124x111 against
  110x113), and the wave glints are thinned so an archipelago has about as many as the shared town.
- Switchboard adapter 0.5.0: `toSnapshot(input, { islands: true })` sets `layout: 'apart'`, so every engineer is an
  island of their own. Default off: the roster draws as before.
- Host: switching `layout` rebuilds the world (it is part of the rebuild signature).
- Visual: new scenes `switchboard-islands-1`, `-3`, `-8` and `-join` (the 3-engineer roster plus one) from
  `adapters/switchboard/fixtures/islands/` (fake handles). Darwin goldens rendered; the Linux goldens are copies of
  them, as the earlier Linux goldens matched macOS pixel for pixel. Tests: `engine/test/engine-apart.test.mjs`
  (determinism, join and leave stability, size caps, one island per project).
- Host: `village.describe()` returns what the last frame drew as plain JSON (projects with tile and screen bounds,
  agents with `needsYou` and sprite rects, labels, badges, camera, loop state), for hosts and agents that check a
  village without screen capture. Computed only when called. Test: `host/test/village.test.mjs`.
- Snapshot contract 1.3 (no new minor: 1.3 is unreleased), additive: optional `projects[].label`, the text of a
  project's sign in place of its name. Display only: `name` stays the key and world hooks never see it (WorldInput is
  unchanged). The view keeps its first line, whitespace collapsed, at most 40 characters, and has no `label` key without
  one. Compat: `compat/project-label.test.mjs` (every frozen fixture has the same view and WorldInput; a label changes
  neither the WorldInput nor the world).
- Engine (mod API, additive, no `API_VERSION` change): a `VenueSite` may name an `owner` (a project key); that venue then
  berths only the owner's PRs, and `world.venues[id].owner` carries it. A `VenueDef` may list `takes: [kind]`, other
  venue kinds whose PRs it also berths. Test: `engine/test/mod-venue.test.mjs`.
- agentville.fantasy: each island's jetty has 6 berths (one along the pier, five at anchor in the open water south of the
  island), `takes: ['harbour']`, and its site's `owner` is the island's project. So an open PR that would be a ship at
  the harbour is a ship at its own island's jetty in the separate layout. The ships are the harbour's ships (moored,
  bobbing, sailing away when the PR merges); the jetty adds no tug, boats or gulls and nothing to the static layer.
- Switchboard adapter 0.6.0: `input.islands` (`{ [engineerHandle]: { name?, world? } }`, from the island files): `name`
  becomes `project.label`, `world` the island's look (`worlds[engineer]` still wins, then `islands[engineer].world`,
  then `session.world`). `input.prs` (`{ [engineerHandle]: [{ id, title?, state?: 'open'|'merged' }] }`): the first 6
  open PRs per engineer become `dock.loading` entries (ships at that engineer's jetty), merged ones `dock.sailed` (not
  drawn). Titles are dropped. A PR that cannot be drawn is skipped with an `onWarning` message. Without `prs` the dock
  stays empty, as before. Test: `adapters/switchboard/test/islands-prs.test.mjs`.
- Render and host: a village sign shows its project's `label` when it has one. `village.describe()` gives each project
  `label` (or null) and `prs`, the number of its PRs drawn as ships (they hold a berth this poll).
- Island files: `islands/<handle>.json` (`{ v: 1, handle, github?, name?, world?, decor?: [] }`), one per engineer, seeded
  for don, matt and qin. `islands/schema.js` holds the rules (pure, for apps too: `validateIsland`, `islandsInput`);
  `npm run check` checks every file and its CODEOWNERS line (`tools/islands.mjs`); `npm run new -- island <handle>
  [--github <login>]` writes a file and its CODEOWNERS line. `.github/CODEOWNERS`: `/islands/` for the maintainers, then
  one line per file that adds its engineer. Test: `tools/test/islands.test.mjs`.
- Visual: new scene `switchboard-islands-ships` (`adapters/switchboard/fixtures/islands/islands-ships.json`: 3 islands
  with 0, 2 and 5 ships). Darwin goldens rendered; the Linux goldens are copies of them, as for the other island scenes.
  Every other golden is unchanged.
- Separate layout, a natural archipelago (engine `world/apart.js`, agentville.fantasy `layout/islands.js`). Placement:
  a newcomer looks along 24 rays from the middle of the areas already taken, at angles and with an extra gap (0 to
  `spread` tiles) drawn from its name, takes the first free centre on each ray, and of those the nearest (plus 0.5 per
  tile it widens the cluster's box, plus a jitter from its name). So islands form a loose round cluster with uneven gaps
  and offsets, not a lattice. Stability is as before: a placed area is stored and never moves when another project joins
  or leaves; only the newcomer looks. Defaults now `reach` 5 to 8 (room for the coast), `gap` 3, new `spread` 1
  (`mod.rules.layout.apart.spread`, additive, no `API_VERSION` change). The coast: past the ring road the land reaches a
  share of the room to the area's edge that four slow waves round the island (seeded by the name) and a fine noise vary,
  so each island has headlands and bays, at least 1.5 tiles of beach and both banks of its jetty's cove. Sandbars:
  islets of 1 to 2 tiles' radius, one at most per 7x7 cell (a draw from the cell), in water 4 to 10 tiles from an
  island and out of each jetty's lane; static ground only (no objects, no animation; wave glints stay about as many).
  The sea margin is 6 tiles. Grids (tiles, 3 / 8 / 20 engineers of the visual fixtures): 76x75 / 124x125 / 183x184,
  against 74x76 / 124x111 / 172x175 before (+1%, +13%, +12% in area). Tests: `engine/test/engine-apart.test.mjs`
  (a 3-cluster is a triangle, uneven gaps, the size caps, an uneven coast, islets small, clear of the islands and
  independent of the input order; the join and leave tests unchanged).
- Skins per island follow everything (docs/skins.md "A skin per project"). Found: the island's ground took its skin only
  inside the block (beach, meadow and the ring road's edge kept the page skin), and every sprite without a style
  (trees, bushes, props, the jetty, skiff and bollards, ships) and the fixed colours of building art (a windmill's stone
  and sails, barns, granaries) were the page world's on every island, cached under one key. Fixed: the resolved world
  keeps its skin's tints (`skinTints`; `worldTints(id)` from `engine/index.js`); the ground paints every land tile of an
  area with that project's skin and mixes the engine-reserved ground colours through its tints; the renderer rasters a
  project's sprites from its style with the tints taken out and mixes each pixel through them once per sprite build
  (`render/skin-tint.js`; the tint joins the sprite key), and does the same for its ships (`render/craft-art.js`) and
  windmill sails. A page world with a tint now tints all its art too. Stay page-wide: `sea`, `light` (one veil over the
  map), the islets, and `events` effect colours (the host passes the page skin to the events hook; `host/village.js`
  would need to pass one per project). `agentville.base` cannot be an island skin on a fantasy page (another
  `skinRoot`: other terrain codes and look code); it falls back to the page skin, as before. A skin without a `tint`
  changes only what its keys colour.
- New skin-only world `agentville.frost` (a pale winter tint), the third look for the skins scene. Test:
  `worlds/agentville.frost/test/skin.test.mjs`.
- Visual: new scenes `switchboard-islands-20` (`islands-20.json`, 20 fake handles) and `switchboard-islands-skins`
  (`islands-skins.json`: fantasy, dusk and frost islands, two ships each). Goldens changed on purpose: every
  `switchboard-islands-*` (new placement, coast and sandbars) and `two-skins` (the dusk block's trees, props and fixed
  building colours now take its tint). Linux goldens are copies of the darwin ones, as before (they matched pixel for
  pixel). Every other golden is unchanged.
- Host and render, additive: `createVillage(host, { memory })` sets the render cache budgets (`render/memory.js`):
  `'low'` (sprite cache 16 MB, ground bakes 8 MB per class, Map tile pages 8 MB, 2 actor-atlas pages, no idle prefetch,
  no Map tiles stored in IndexedDB) or an object of `spriteMB`, `groundMB`, `tileMB`, `atlasPages`, `prefetch`,
  `tileStore` (with `preset: 'low'` to start from low). No option: the old budgets, the same pixels.
  `village.release()` drops the render caches and kept layers now and frees the ground, Map tile and atlas canvases at
  once (0 x 0: a hidden WebKit page runs no GC, so dropped canvases otherwise stay); the next frame builds them again.
  `describe().loop.released` counts the calls. Tests: `render/test/render-memory.test.mjs`, `host/test/village.test.mjs`.
- macOS app: `memory: 'low'`; every 2D canvas CPU-backed (at Map zoom the GPU process went from 13-100% CPU to about
  5%); 4 fps while the window is key, 0 (draw on a change only) while it shows but another app is active
  (`FPSBackground`); after 30 s hidden the page drops its caches (`ReleaseAfterS`), after 10 minutes the web view goes
  as on close and comes back when the window shows (`UnloadAfterS`); `scity do minimize | deminimize`; `scity scene`
  has a `caches` block.
- agentville.fantasy: `SEA_GAP` (5 tiles) and `SEA_GAP_SPREAD` (2) in `rules.js` set the open sea between islands
  (`rules.layout.apart.gap` and `.spread`), so each island reads as its own; tune the archipelago's spacing there.

## 0.1.3

Additive host option. Hosts that do not pass it see no change.

- Host: `options.fps` caps the ambient animation (0 to 60, default 8, the old fixed rate). `fps: 0` stops the
  ambient frames, so a still village draws only on a change (snapshot, camera, input, sprites loading).
  `village.setFps(n)` changes it at run time; `debug().fps` reports it. Camera tweens still run at the display rate.
  `render` exports `FPS` and `nextFrame` takes an optional `fps`. Tests: `host/test/village.test.mjs`,
  `engine/test/engine-int-m4.test.mjs`.

## 0.1.2

Fixes from a review. Hosts that pinned 0.1.1 see no change in layout or drawing, except an agent with the new
`needsYou` field.

- Snapshot contract 1.2.0 (`SNAPSHOT_MINOR` 2), additive: optional `agents[].needsYou` (boolean). An agent with
  `needsYou: true` wears a "needs you" badge (a question mark on magenta) instead of its status badge; an error or a
  pushed notice still comes first. 1.0 and 1.1 snapshots validate and draw as before; Agentville never sets it.
  Compat: `compat/contract.test.mjs` (needsYou case), `compat/skins.test.mjs` (version).
- Contract: a non-object element of `agents[].prs`, `everyone`, `everyone[].prs` or `projects[].prs` is a
  `SnapshotError` naming its path (was a `TypeError` in `makeView`). `toSnapshotView` throws a `SnapshotError` for a
  view from a newer contract major (was relabelled as the current one).
- Switchboard adapter 0.4.0: sets `needsYou` for `needs_human` and pending exchanges; sets `shortName` to the handle;
  an unknown `status` draws as idle and a bad `lastHeartbeat` as 0, each reported through `opts.onWarning`.
- Packaging: the plugin indexes are committed and `prepare` is gone, so `npm ci --ignore-scripts` loads the package;
  `npm run check` fails on a stale index (`npm run plugins` rewrites it). The tarball leaves out tests and goldens
  (9.9 MB to 1.0 MB) and keeps every path Agentville imports.
- Tools run through a symlinked path now work (they compared argv[1] with the real path and exited 0 silently).
- Boundary lint: M5 also catches `crypto` and `Date(`; M5/M7 catch `globalThis.`, `self.` and `window.` prefixes;
  adapters and overlays get M5 and M7, and `engine/` gets M7. `--host <dir>` accepts Agentville's deprecated stub
  `<dir>/web/src/engine/mod/public.js` as `#agentville/mod`.
- Host: `destroy()` removes every listener and timer and stops a running build; `update()` after `destroy()` does
  nothing. With no store passed, the seed and salt are fixed, so a host without storage gets the same town on every
  load (a host store keeps the old keys and values). The actor art writes its first-seen order to the host store.
  `update(source)` builds the view once. The OS reduced-motion setting is read when needed again, as the original
  engine did.
- Docs: a host that sends a built view rebuilds it with `selected` before `setSelected`; a raw `/api/agents` payload
  does not hide hidden agents or quiet projects (use `adapters/agentville`).

## 0.1.1

Name and links only: the package is `@matthxie/switchboard-city` and lives at github.com/matthxie/switchboard-city. Hosts change the dependency and import names; no code or contract change.

## 0.1.0

First release: the Agentville village engine as a package, extracted from qin2500/agentville at 6e6919c.

- Host API: `createVillage(host, options)` replaces Agentville's `createEngine(app)`. The host gives callbacks,
  DOM elements, a store, a clock and snapshots; the package reads no app state.
- Snapshot contract 1.1.0 (`SNAPSHOT_VERSION` 1, `SNAPSHOT_MINOR` 1): Agentville's snapshot shape (1.0) plus the
  optional `project.world` (1.1, a per-island skin) and `counts`. `validateSnapshot`, `assertSnapshot`,
  `toSnapshotView`. Compat: `compat/contract.test.mjs`, `compat/agentville-payload.test.mjs`, the skin compat test.
- Mod API unchanged: `#agentville/mod`, `API_VERSION` 1, the same hooks and the same lint rules M1-M7. Third-party
  worlds register with `registerWorlds`.
- Worlds: `agentville.base`, `agentville.fantasy` (its look moved into `skin.js`, pixel-identical), `agentville.dusk`
  (a skin-only example).
- Adapters: `agentville` (the `/api/agents` payload), `switchboard` (roster sessions and pending exchanges).
- Overlays: `message-traffic` (off by default).
- Fixes: Map-zoom renders that never settled (prefetch-queued sprites now drain); sprite anchors kept after a cache
  eviction (sails and flags no longer drop at Map zoom).
- Tooling: one plugin model (`npm run new`, `plugin check`, `preview`, `gallery`), boundary lint with layer rules,
  headless render, visual goldens, compat suite, CI.
