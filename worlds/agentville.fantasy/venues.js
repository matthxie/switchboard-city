// agentville.fantasy venue definitions (api.js VenueDef), keyed by kind: the harbour.
// The layout's harbour site (kind 'harbour', id 'dock') gives `anchor` = { tx: cx, ty: foot } and, when it has them,
// `data` = { cx, foot, sea }: cx the main pier's west tile column (under the town square), foot the shore row, sea the
// first water row. Geometry follows the classic harbour (web/src/dock-art.js harbourGeom, 16 px = 1 tile) in tiles:
// piers 7 tiles apart, 2 wide, pointing south; a berth is 3 tiles of a pier side.
//
// Size: the harbour follows the lifetime PRs sailed (load.merged: tiers at 10/40/120) and never
// shrinks below that; the PRs loading now can grow it further (tiers at 4/8/13/21/31/46) and that part shrinks only
// after ten minutes of needing less (shrinkAfterMs: the engine holds the level). Tiers 5-7 come from the load alone and
// turn the harbour into a fantasy trading port, a step of craft each (develop below): tier 5 stone piers, treadwheel
// cranes and a customs house, bonded warehouses, a cistern and a heap of goods in the clearing behind the quay; tier 6 a
// wagon road with drays, stone jib cranes, the south breakwater widened into a wharf for the big ships with timber guild
// warehouses, and a shipyard (slipway, rope walk, timber, saw pit) on land reclaimed west of the basin; tier 7 a grand
// merchant port: rune cranes along the wharf, a cargo yard of coloured lots, a mine-cart line, great casks, the guild
// exchange with its tower, light orbs, and berths along both faces. The piers stop at 6 berths a side (tier 6); the
// wharf berths take the rest. The cove is not widened and the site rect does not change with the level, so the village
// never moves: the port is built out over open water (rows sea + 3 on, where no seed ever has land) and inside the
// clearing. The lifetime rank (load.rank, the classic dock level 1..5) adds its touches: pier-head lamps (2+), the
// warehouse (3+), the tier-1 crane (4+), the flag and the second pier-head lamp (5). Both are packed into the venue
// level: level = tier + 4 * (rank - 1), 1..20, for tiers 1-4 (as before, so a saved level keeps its meaning), and
// 20 + 5 * (tier - 5) + rank, 21..35, for tiers 5-7.
//
// `plan` lays out, by tier: plank piers (walkable decks), a stone quay (tier 2+, a walkable deck), the crate yard,
// cranes, warehouses, lamps, channel buoys, a breakwater with a lighthouse and a beacon (tier 3+), the port's own
// buildings and yards (tier 5+), and berths: pier berths (ids p<pier><w|e><n>, the main pier first), wharf berths (ids
// w<n>, tier 6+: one big ship each, along the wharf) then berths at anchor (ids a<n>) for the overflow.
// Models are engine-scale props (web/src/engine/art/props): pier, bollard, skiff, lamp, banner, crates, quay, crane,
// warehouse, buoy, breakwater, lighthouse, beacon; from tier 5 also treadcrane, jibcrane, runecrane, customs, bondstore,
// cistern, goodsheap, cask, cargolot, track, drays, minecarts, slipway, ropewalk, timberstack, sawpit, exchange, apron,
// lightorb. The port's vehicles (hand carts, ox carts, cargo golems) are ambient actors (ambient/yard.js), and a brig at a
// wharf berth is a galleon there (ambient/ship.js).

// parity: har.tiers-1-4-by-prs-loading
/** Harbour tier by PRs loading now (classic dock-art.js tierFor). */
export const tierFor = n => (n <= 3 ? 1 : n <= 7 ? 2 : n <= 12 ? 3 : n <= 20 ? 4 : n <= 30 ? 5 : n <= 45 ? 6 : 7);
/** The biggest harbour tier. */
export const MAX_TIER = 7;
/** Lifetime floor (classic dock-art.js tierForTotal): PRs ever sailed reach these tiers and the harbour keeps them. */
export const LIFETIME_TIER2 = 10, LIFETIME_TIER3 = 40, LIFETIME_TIER4 = 120;
export const tierForTotal = t => (t >= LIFETIME_TIER4 ? 4 : t >= LIFETIME_TIER3 ? 3 : t >= LIFETIME_TIER2 ? 2 : 1);
// parity: har.shrink-hysteresis-10min
/** The loading part shrinks only after needing a smaller tier this long (classic dock-art.js SHRINK_MS). */
export const SHRINK_MS = 10 * 60e3;
export const RANK_MAX = 5;

const clampTier = t => Math.min(MAX_TIER, Math.max(1, t | 0 || 1));
const clampRank = r => Math.min(RANK_MAX, Math.max(1, Number.isInteger(r) ? r : 1));
const BIG = 4 * RANK_MAX;                // the last level of tiers 1..4; tiers 5..7 pack above it
/** The venue level for a tier (1..7) and a lifetime rank (1..5): 1..20 for tiers 1..4 (rank 1 gives level = tier), 21..35
 *  for tiers 5..7 (each tier above the last, so a bigger harbour is always a higher level). */
export const levelOf = (tier, rank = 1) => {
  const t = clampTier(tier), r = clampRank(rank);
  return t <= 4 ? t + 4 * (r - 1) : BIG + RANK_MAX * (t - 5) + r;
};
/** The tier and rank a level packs. */
export function decodeLevel(level) {
  const l = Math.max(1, Number.isInteger(level) ? level : 1) - 1;
  if (l >= BIG) { const b = Math.min(l - BIG, RANK_MAX * (MAX_TIER - 4) - 1); return { tier: 5 + Math.floor(b / RANK_MAX), rank: (b % RANK_MAX) + 1 }; }
  return { tier: (l % 4) + 1, rank: Math.min(RANK_MAX, Math.floor(l / 4) + 1) };
}

/** The harbour's level: tier = max(loading tier, lifetime tier), rank = load.rank. Shrinking is held by the engine
 *  (shrinkAfterMs); a rank step taken while the tier would drop keeps the old tier, so the drop still waits its turn. */
function level(load, prev) {
  const n = Number.isFinite(load?.states?.loading) ? load.states.loading : (load?.prs ?? 0);
  const merged = Number.isFinite(load?.merged) ? load.merged : 0, rank = clampRank(load?.rank);
  let tier = Math.max(tierFor(n), tierForTotal(merged));
  if (Number.isInteger(prev)) { const p = decodeLevel(prev); if (rank > p.rank && tier < p.tier) tier = p.tier; }
  return levelOf(tier, rank);
}

// parity: har.berths-and-at-anchor, har.cranes, har.crate-yard, har.warehouses, har.level-touches, har.beacon
const FIVE = [-2, -1, 0, 1, 2];
const PIERS = [null, [0], [-1, 0, 1], [-2, -1, 0, 1], FIVE, FIVE, FIVE, FIVE];
const UNITS = [null, 4, 4, 5, 6, 10, 12, 12];   // classic berth units per pier side (26 px each); a berth here is 2 of them
const PITCH = 7, PIER_W = 2, SHIP = 3;   // tiles
export const PIER_ID = /^p\d/;           // pier berth ids
export const WHARF_ID = /^w\d/;          // wharf berth ids (tier 6+): one big ship each; anything else is at anchor
/** Wharf berths lie WHARF_PITCH tiles apart along the wharf face: a brig's hull (4.5 tiles) fits one with room to spare. */
export const WHARF_PITCH = 5;
/** How far west of the main pier the tier-7 cargo yard reaches (its west face), and the site rect's west edge past it. */
export const YARD_WEST = 40, SITE_WEST = 46;
// parity: har.ships-along-the-pier
/** A moored ship lies along its pier, bow out to sea (+y): engine facing 1 (SW on screen, the art's 'S' heading), as
 *  classic dock-art moors every ship heading 'S'. Facing 2 (-x) laid every hull across its pier, so a brig sat on the
 *  planks and on the ships either side of it. */
export const MOOR_FACE = 1;

/**
 * Where everything stands, in tiles. Pure; also used by the plan's tests and by ambient code that wants the harbour's
 * shape (sail-out course, tug and rowboat water).
 * @returns {{ tier, rank, cx, foot, sea, quay: object|null, y0, tail, piers: Array<{ k, x }>, xmin, xmax, bw: object|null }}
 */
export function harbourGeom({ cx, foot, sea }, lv) {
  const { tier, rank } = decodeLevel(lv);
  const hasQuay = tier >= 2, per = UNITS[tier] >> 1;
  const y0 = hasQuay ? sea + 2 : sea;               // the berths start below this row
  const tail = y0 + per * SHIP;                     // a pier's last row
  const piers = PIERS[tier].map(k => ({ k, x: cx + k * PITCH }));
  const xmin = piers[0].x, xmax = piers[piers.length - 1].x + PIER_W - 1;
  let bw = null;
  if (tier >= 3) {
    const yb = tail + 4, xw = xmin - 5, tip = xmax + 2, xe = xmax + 7;
    bw = { yb, xw, tip, xe, mouth: xmax + 5 };
  }
  const quay = hasQuay ? { x0: bw ? bw.xw - 1 : xmin - 4, x1: bw ? bw.xe + 1 : xmax + 4, y0: foot, y1: sea + 1 } : null;
  // tier 6+: the south arm of the breakwater is widened into a wharf (4 rows; at tier 7 it runs west to
  // YARD_WEST); its berths lie along the south face, WHARF_PITCH apart, and stop short of the lighthouse and the mouth.
  // Tier 6 adds a pad reclaimed west of the basin (the shipyard), tier 7 the merchant port's cargo yard there. Both start at
  // row sea + 3: the island never reaches past sea + 2 beside the cove (land.js: the land is at most 8 rows past the town,
  // the quay row is 5), so they never land on the island whatever the seed.
  let wharf = null, yard = null;
  if (tier >= 6 && bw) {
    const x0 = tier >= 7 ? cx - YARD_WEST : bw.xw, y1 = bw.yb + 3;   // four rows: warehouses or crane backs, the road, the cranes
    wharf = { x0, x1: bw.tip + 1, y0: bw.yb, y1 };
    yard = tier >= 7 ? { x0, x1: bw.xw - 1, y0: sea + 3, y1: bw.yb - 1 } : { x0: bw.xw - 13, x1: bw.xw - 1, y0: sea + 3, y1: sea + 11 };
  }
  return { tier, rank, cx, foot, sea, quay, y0, tail, per, piers, xmin, xmax, bw, wharf, yard };
}

/** The wharf berths (tier 6+), in fill order: along the wharf's south face west to east (a hull ends 3.75 tiles past its
 *  berth, short of the lighthouse at the tip), then (tier 7) the cargo yard's west face north to south. A hull lies alongside
 *  the wharf (facing 0 along the south face, 1 along the west face). */
export function wharfBerths(G) {
  const { wharf, yard, bw, tier } = G, out = [];
  if (!wharf) return out;
  for (let x = wharf.x0 + 1; x + 4 <= bw.tip; x += WHARF_PITCH) out.push({ id: `w${out.length}`, tx: x, ty: wharf.y1 + 1, face: 0 });
  if (tier >= 7) for (let y = yard.y0 + 1; y + 4 <= wharf.y0; y += WHARF_PITCH) out.push({ id: `w${out.length}`, tx: yard.x0 - 1, ty: y, face: 1 });
  return out;
}

// parity: har.port-development
/** Tier 5+: the port's own buildings and yards, a step of craft a tier (a fantasy trading port: timber, stone, then a
 *  touch of magic).
 *  - The back rows (the clearing between the town and the quay: rows foot-3..foot-1 over the cove's columns cx-20..cx+24,
 *    land for every seed; the footpath is cx..cx+1, the crate yard cx+2..cx+7): the customs house and bonded warehouses
 *    from tier 5 with a cistern and a heap of goods; from tier 6 a wagon road with drays along the back row, cargo lots
 *    and great casks in place of the cistern and the heap.
 *  - The wharf (tier 6: stone jib cranes and timber guild warehouses; tier 7: a rune crane over every other south berth,
 *    wharf lanterns between).
 *  - The land reclaimed west of the basin (tier 6: a shipyard: a slipway with a hull on the stocks, a rope walk, timber
 *    stacks and a saw pit; tier 7: the merchant port's cargo yard: a mine-cart line with its carts, eight cargo lots,
 *    great casks, the guild exchange and light orbs, laid out with lanes between the lots for the cargo golems). */
function develop(G, add) {
  const { tier, cx, foot, wharf, yard } = G, R0 = foot - 3, R1 = foot - 2;
  const put = (dx, ty, o) => add({ kind: 'prop', tx: cx + dx, ty, walk: 'block', ...o });
  const wh = (x, ty, o) => add({ kind: 'prop', tx: x, ty, walk: 'block', ...o });
  // ---- the back rows
  put(-6, R1, { id: 'customs', model: 'customs', w: 4, h: 2, z: 48 });
  put(-12, R1, { id: 'bond0', model: 'bondstore', w: 4, h: 2, z: 34, variant: 0 });
  put(-18, R1, { id: 'bond1', model: 'bondstore', w: 4, h: 2, z: 34, variant: 1 });
  if (tier === 5) {
    put(9, R1, { id: 'cistern', model: 'cistern', w: 2, h: 2, z: 40 });
    put(13, R1, { id: 'bond2', model: 'bondstore', w: 4, h: 2, z: 34, variant: 2 });
    put(18, R1, { id: 'bond3', model: 'bondstore', w: 4, h: 2, z: 34, variant: 3 });
    put(22, R1, { id: 'goods', model: 'goodsheap', w: 3, h: 2, z: 16 });
    [[-19, 3, 0], [-14, 4, 1], [-8, 5, 2], [11, 3, 1], [17, 4, 0], [23, 2, 2]].forEach(([dx, n, v], i) =>
      put(dx, R0, { id: `stack${i}`, model: 'crates', z: 8 + 7 * Math.ceil(n / 3), variant: v, walk: 'floor' }));
  } else {
    put(-20, R0, { id: 'road', model: 'track', w: 45, h: 1, z: 2, walk: 'floor', variant: 0 });
    put(-18, R0, { id: 'drays0', model: 'drays', w: 5, h: 1, z: 20 });
    put(12, R0, { id: 'drays1', model: 'drays', w: 5, h: 1, z: 20, variant: 1 });
    put(8, R1, { id: 'lot.b0', model: 'cargolot', w: 3, h: 2, z: 26, variant: 0 });
    if (tier >= 7) put(13, R1, { id: 'lot.b1', model: 'cargolot', w: 4, h: 2, z: 26, variant: 1 });
    else put(13, R1, { id: 'bond2', model: 'bondstore', w: 4, h: 2, z: 34, variant: 2 });
    put(18, R1, { id: 'cask.b0', model: 'cask', w: 2, h: 2, z: 30, variant: 0 });
    put(21, R1, { id: 'cask.b1', model: 'cask', w: 2, h: 2, z: 30, variant: 2 });
    put(23, R1, { id: 'lot.b2', model: 'cargolot', w: 2, h: 2, z: 26, variant: 2 });
  }
  if (!wharf) return;
  // ---- the wharf, and the land reclaimed west of the basin: paved decks over the water (walkable)
  add({ id: 'wharf', kind: 'venue', model: 'apron', tx: wharf.x0, ty: wharf.y0, w: wharf.x1 - wharf.x0 + 1, h: wharf.y1 - wharf.y0 + 1, z: 6, deck: true, variant: tier >= 7 ? 1 : 0 });
  add({ id: 'yard', kind: 'venue', model: 'apron', tx: yard.x0, ty: yard.y0, w: yard.x1 - yard.x0 + 1, h: yard.y1 - yard.y0 + 1, z: 6, deck: true, variant: tier >= 7 ? 1 : 0 });
  const south = wharfBerths(G).filter(b => b.face === 0);
  if (tier === 6) {
    south.forEach((b, i) => { if (i % 2 === 0) wh(b.tx + 1, wharf.y1, { id: `jib${i}`, model: 'jibcrane', w: 2, h: 1, z: 60 }); });
    [cx - 15, cx + 3].forEach((x, i) => wh(x, wharf.y0, { id: `guild${i}`, model: 'bondstore', w: 4, h: 2, z: 34, variant: 3 + i }));
    [cx - 18, cx - 6, cx + 9].forEach((x, i) => wh(x, wharf.y0, { id: `lamp.w${i}`, model: 'lamp', z: 20, walk: 'floor' }));
    // the shipyard: the rope walk along the north row, a lane (row y0 + 1) for the carts, the slipway down to the water at
    // the south edge with its timber stacks and saw pit beside it, the wagon road along the south row
    const { x0, x1, y0, y1 } = yard;
    wh(x0, y0, { id: 'ropewalk', model: 'ropewalk', w: 8, h: 1, z: 18 });
    wh(x0, y0 + 2, { id: 'slipway', model: 'slipway', w: 5, h: 7, z: 40 });
    wh(x0 + 6, y0 + 2, { id: 'timber0', model: 'timberstack', w: 3, h: 2, z: 20, variant: 0 });
    wh(x0 + 6, y0 + 5, { id: 'timber1', model: 'timberstack', w: 3, h: 2, z: 20, variant: 1 });
    wh(x0 + 10, y0 + 2, { id: 'sawpit', model: 'sawpit', w: 2, h: 2, z: 24 });
    wh(x0 + 10, y0 + 5, { id: 'goods.y', model: 'goodsheap', w: 3, h: 2, z: 16 });
    wh(x0 + 5, y1, { id: 'road.y', model: 'track', w: x1 - x0 - 4, h: 1, z: 2, walk: 'floor', variant: 0 });
    wh(x0 + 7, y1, { id: 'drays.y', model: 'drays', w: 4, h: 1, z: 20 });
    [[x1, y0], [x1, y0 + 7]].forEach(([x, y], i) => wh(x, y, { id: `lamp.y${i}`, model: 'lamp', z: 20, walk: 'floor' }));
    return;
  }
  // tier 7: the merchant port
  // a rune crane over every other south berth (one between two hulls reads as separate cranes, not a wall of them), a
  // wharf lantern between the others
  south.forEach((b, i) => {
    if (i % 2 === 0) wh(b.tx + 1, wharf.y0 + 1, { id: `rune${i}`, model: 'runecrane', w: 2, h: 3, z: 90 });
    else wh(b.tx + 2, wharf.y1, { id: `orb.w${i}`, model: 'lightorb', z: 70, variant: 1 });
  });
  const { x0, x1, y0 } = yard;
  wh(x0, y0 + 1, { id: 'minecart.line', model: 'track', w: x1 - x0 + 1, h: 1, z: 2, walk: 'floor', variant: 1 });
  [x0 + 1, x0 + 10].forEach((x, i) => wh(x, y0 + 1, { id: `minecarts${i}`, model: 'minecarts', w: 6, h: 1, z: 16, variant: i }));
  for (const [j, dy] of [4, 8, 12, 16].entries()) for (const [i, dx] of [2, 9].entries()) {
    wh(x0 + dx, y0 + dy, { id: `lot${j}.${i}`, model: 'cargolot', w: 6, h: 2, z: 30, variant: 2 * j + i + 3 });
  }
  [[x1 - 3, y0 + 4], [x1 - 1, y0 + 4], [x1 - 3, y0 + 7], [x1 - 1, y0 + 7]].forEach(([x, y], i) => wh(x, y, { id: `cask.y${i}`, model: 'cask', w: 2, h: 2, z: 30, variant: i }));
  wh(x1 - 3, y0 + 11, { id: 'exchange', model: 'exchange', w: 4, h: 3, z: 82 });
  wh(x1 - 3, y0 + 15, { id: 'lot.y', model: 'cargolot', w: 4, h: 2, z: 30, variant: 11 });
  [[x0 + 8, y0 + 6], [x0 + 8, y0 + 14], [x1 - 4, y0 + 10], [x0 + 1, y0 + 10], [x0 + 1, y0 + 18]].forEach(([x, y], i) =>
    wh(x, y, { id: `orb.y${i}`, model: 'lightorb', z: 70, variant: i % 2 }));
}

function plan({ site, level: lv }) {
  const d = site.data && typeof site.data === 'object' ? site.data : {};
  const cx = Number.isInteger(d.cx) ? d.cx : site.anchor.tx, foot = Number.isInteger(d.foot) ? d.foot : site.anchor.ty;
  const sea = Number.isInteger(d.sea) ? d.sea : foot + 1;
  const G = harbourGeom({ cx, foot, sea }, lv), { tier, rank, quay, y0, tail, per, piers, xmin, xmax, bw, wharf, yard } = G;
  const objects = [], nodes = { foot: { tx: cx, ty: foot }, yard: quay ? { tx: cx + 3, ty: foot - 1 } : { tx: cx, ty: foot } };
  const add = o => objects.push({ z: 0, walk: 'floor', variant: 0, w: 1, h: 1, ...o });

  // ---- berths: the main pier first, west side before east (dock-art.js lane order), then at anchor
  const lanes = [];
  for (const p of piers) for (const side of ['w', 'e']) lanes.push({ ...p, side });
  lanes.sort((a, b) => Math.abs(a.k) - Math.abs(b.k) || a.k - b.k || (a.side === 'w' ? -1 : 1));
  const berths = [];
  for (const { k, x, side } of lanes) {
    const bx = side === 'w' ? x - 1 : x + PIER_W;
    for (let j = 0; j < per; j++) {
      const id = `p${k + 2}${side}${j}`, ty = y0 + 1 + j * SHIP;
      berths.push({ id, tx: bx, ty, face: MOOR_FACE });
      nodes[`deck-${id}`] = { tx: side === 'w' ? x : x + 1, ty };   // where a porter stands to load this berth
    }
  }
  // wharf berths (tier 6+): along the wharf's south face, then (tier 7) the cargo yard's west face; a hull lies alongside.
  // No deck nodes for them: a porter finds the wharf beside the hull (ship.js berthSide), and the 60 pier deck nodes of
  // tiers 6-7 already come near the engine's MAX_NODES (64).
  for (const b of wharfBerths(G)) berths.push({ id: b.id, tx: b.tx, ty: b.ty, face: b.face });
  const anchors = [];
  if (wharf) for (let x = wharf.x0 + 2; x < bw.tip - 2; x += 3) anchors.push([x, wharf.y1 + 6]);
  else if (bw) for (let x = bw.xw + 2; x < bw.tip - 2; x += 3) anchors.push([x, bw.yb + 4]);
  else {
    const ay = tail + 4;
    anchors.push(...piers.map(p => [p.x + 1, ay]), [xmin - 6, ay], [xmax + 6, ay - 1], [xmin - 12, ay + 1], [xmax + 12, ay]);
  }
  anchors.forEach(([tx, ty], i) => berths.push({ id: `a${i}`, tx, ty, face: MOOR_FACE }));

  // ---- piers: plank decks (walkable) in berth-length planks, bollards where each berth starts, cranes at the root
  const top = quay ? quay.y1 + 1 : sea;
  for (const { k, x } of piers) {
    for (let ty = top, n = 0; ty <= tail; ty += SHIP, n++) {
      // tier 5+: stone piers (variants 4..7 of the pier art)
      add({ id: `pier${k + 2}.${n}`, kind: 'venue', model: 'pier', tx: x, ty, w: PIER_W, h: Math.min(SHIP, tail - ty + 1), deck: true, variant: ((k + 2 + n) & 3) + (tier >= 5 ? 4 : 0) });
    }
    for (let j = 0; j < per; j++) for (const bx of [x, x + PIER_W - 1]) {
      add({ id: `bol${k + 2}.${bx - x}.${j}`, kind: 'prop', model: 'bollard', tx: bx, ty: y0 + 1 + j * SHIP, z: 6, variant: (k + 2) & 3 });
    }
    if (rank >= 2) add({ id: `lamp.p${k + 2}w`, kind: 'prop', model: 'lamp', tx: x, ty: tail, z: 20 });
    if (rank >= 5) add({ id: `lamp.p${k + 2}e`, kind: 'prop', model: 'lamp', tx: x + 1, ty: tail, z: 20 });
    // the crane at the pier root: timber (tiers 2-4), a treadwheel crane (5), a stone jib crane over the whole pier (6+)
    if (tier >= 6) add({ id: `crane.p${k + 2}`, kind: 'prop', model: 'jibcrane', tx: x, ty: y0, w: PIER_W, z: 60, walk: 'block', variant: 1 });   // v1: the jib along the quay (+x)
    else if (tier === 5) add({ id: `crane.p${k + 2}`, kind: 'prop', model: 'treadcrane', tx: x, ty: y0, z: 52, walk: 'block', variant: 1 });
    else if (tier >= 3 || (tier === 2 && k !== 0)) add({ id: `crane.p${k + 2}`, kind: 'prop', model: 'crane', tx: x, ty: y0, z: 46, walk: 'block' });
  }

  if (!quay) {
    // tier 1: a jetty off the beach, a skiff at its mooring; the warehouse (rank 3+) and the crane (rank 4+) on the bank
    add({ id: 'skiff0', kind: 'prop', model: 'skiff', tx: cx - 4, ty: sea + 1, w: 1, h: 3, variant: 1 });
    if (rank >= 3) add({ id: 'shed0', kind: 'prop', model: 'warehouse', tx: cx - 4, ty: foot - 1, w: 3, h: 2, z: 30, walk: 'block' });
    if (rank >= 4) add({ id: 'crane.bank', kind: 'prop', model: 'crane', tx: cx + 3, ty: foot, z: 46, walk: 'block' });
    if (rank >= 5) add({ id: 'flag', kind: 'prop', model: 'banner', tx: cx + 2, ty: sea, z: 24 });
  } else {
    // the quay: one stone slab along the shore, walkable
    add({ id: 'quay', kind: 'prop', model: 'quay', tx: quay.x0, ty: quay.y0, w: quay.x1 - quay.x0 + 1, h: quay.y1 - quay.y0 + 1, z: 6, deck: true });
    for (const [i, x] of [quay.x0, cx - 1, quay.x1].entries()) add({ id: `lamp.q${i}`, kind: 'prop', model: 'lamp', tx: x, ty: quay.y1, z: 20 });
    if (rank >= 5) add({ id: 'flag', kind: 'prop', model: 'banner', tx: cx - 2, ty: foot, z: 24 });
    // the crate yard on land east of the footpath: crates waiting for the porters (the yard node is their pick-up tile)
    [[cx + 4, foot - 2, 4], [cx + 5, foot - 1, 2], [cx + 6, foot - 2, 5]].forEach(([tx, ty, n], i) =>
      add({ id: `crates${i}`, kind: 'prop', model: 'crates', tx, ty, z: 8 + 7 * Math.ceil(n / 3), variant: i % 3 }));
    // warehouses on the quay: the west end and between the piers (not east of the main pier: the footpath and yard)
    const gaps = [];
    { const b = xmin - 2, w = Math.min(4, b - quay.x0 + 1); if (w >= 2) gaps.push([b - w + 1, w]); }
    for (let i = 0; i + 1 < piers.length; i++) if (piers[i].k !== 0) gaps.push([piers[i].x + 3, 3]);
    const want = tier >= 3 ? gaps : rank >= 3 ? gaps.filter(g => g[0] > xmin).slice(-1) : [];
    // tier 6+: the timber sheds are rebuilt in brick
    want.forEach(([tx, w], i) => add({ id: `shed${i}`, kind: 'prop', model: tier >= 6 ? 'bondstore' : 'warehouse', tx, ty: foot, w, h: 2, z: 30, walk: 'block', variant: i % 5 }));
  }

  if (tier === 2) {
    // channel buoys either side of each fairway between the piers
    const fairs = [...new Set(piers.flatMap(p => [p.x - 3, p.x + PIER_W + 2]))].sort((a, b) => a - b);
    fairs.forEach((f, i) => {
      add({ id: `buoy${i}r`, kind: 'prop', model: 'buoy', tx: f - 1, ty: tail + 2, z: 12, variant: 0 });
      add({ id: `buoy${i}g`, kind: 'prop', model: 'buoy', tx: f + 1, ty: tail + 2, z: 12, variant: 1 });
    });
  }
  if (bw) {
    // the breakwater: a west arm down from the quay and along the basin's south side to the lighthouse, an east mole
    // with the beacon on its end; the mouth between them is marked with buoys. Tier 6+: the south side is the wharf and the
    // west arm a paved causeway out to it (a walkable deck).
    const { yb, xw, tip, xe, mouth } = bw, from = quay.y1 + 1;
    add({ id: 'bw.west', kind: 'prop', model: 'breakwater', tx: xw, ty: from, w: 1, h: yb - from, z: 8, ...(wharf ? { deck: true } : {}) });
    if (!wharf) add({ id: 'bw.south', kind: 'prop', model: 'breakwater', tx: xw, ty: yb, w: tip - xw, h: 1, z: 8 });
    add({ id: 'bw.east', kind: 'prop', model: 'breakwater', tx: xe, ty: from, w: 1, h: yb - from + 1, z: 8 });
    add({ id: 'lighthouse', kind: 'prop', model: 'lighthouse', tx: tip, ty: yb, w: 2, h: 2, z: 68, walk: 'block' });
    add({ id: 'beacon', kind: 'prop', model: 'beacon', tx: xe, ty: yb + 1, z: 30, walk: 'block' });
    [[mouth - 1, yb + 2, 0], [mouth + 1, yb + 2, 1], [mouth - 2, yb + 6, 0], [mouth + 2, yb + 6, 1]].forEach(([tx, ty, v], i) =>
      add({ id: `buoy.m${i}`, kind: 'prop', model: 'buoy', tx, ty, z: 12, variant: v }));
    nodes.mouth = { tx: mouth, ty: yb };
    nodes.offing = { tx: mouth, ty: yb + 8 };
    if (!wharf) nodes.tug = { tx: tip - 5, ty: yb - 2 };   // (not read; left out from tier 6, where it was the 65th node)
  } else {
    nodes.mouth = { tx: cx + 1, ty: tail + 2 };
    nodes.offing = { tx: cx + 1, ty: tail + 9 };
  }
  if (tier >= 5) develop(G, add);
  return { objects, nodes, berths };
}

// parity: har.brig-takes-two-berths
/** A berth is SHIP tiles of a pier side; a brig's hull is 4.5 tiles (classic dock-art: a cargo ship takes 3 berth units
 *  where a sloop takes 2), so a brig on a pier takes a head and the berth inside it (BRIG_SPAN berths). ship.js moors it
 *  with its bow at the head's sea end, over both. */
export const BRIG_SPAN = 2;
/** The pier berth just inside b (toward the quay, same pier side), or null. */
const innerOf = (pier, b) => pier.find(o => o.tx === b.tx && o.ty === b.ty - SHIP) ?? null;

/** Which berth each harbour PR takes (VenueDef.assign; the 5th argument tells ship classes). Stable: a PR keeps the
 *  pier or wharf berth it had while that still fits. A brig on a pier takes a head (the outermost berth of a pier side)
 *  AND the berth inside it, which no other ship may take; a new brig takes a wharf berth (tier 6+: one big ship each),
 *  else a head whose inner berth is free, else any free pier berth with a free berth inside it (classic dock-art also lays
 *  a brig along any free run), else lies at anchor, and only when all are full squeezes onto any free pier berth. A smaller
 *  ship takes a plain berth first (neither a head nor the berth inside one), then the berths inside heads, then heads, so
 *  the heads stay free for brigs, then the wharf. The overflow lies at anchor. A ship at anchor is never kept there while a
 *  berth is free: it is placed afresh every time (it keeps its anchor berth only when there is still no berth for it), so
 *  the ships that waited outside a small harbour come in as soon as it grows. */
function assign(prIds, berths, prev, ctx, info = {}) {
  const ids = prIds.slice(0, berths.length), byId = new Map(berths.map(b => [b.id, b])), used = new Set(), out = {};
  const pier = berths.filter(b => PIER_ID.test(b.id)), wharf = berths.filter(b => WHARF_ID.test(b.id)), outer = new Map();
  for (const b of pier) { const k = `${b.tx}`; if (!outer.has(k) || outer.get(k).ty < b.ty) outer.set(k, b); }
  const isHead = b => outer.get(`${b.tx}`) === b;
  const heads = pier.filter(isHead), inner = new Set(heads.map(h => innerOf(pier, h)).filter(Boolean));
  const plain = pier.filter(b => !isHead(b) && !inner.has(b)), insides = pier.filter(b => inner.has(b));
  const atAnchor = berths.filter(b => !PIER_ID.test(b.id) && !WHARF_ID.test(b.id));
  const alongside = b => !!b && (PIER_ID.test(b.id) || WHARF_ID.test(b.id));
  const big = id => info?.[id]?.model === 'brig';
  const free = b => b && !used.has(b.id);
  // a brig on a pier also holds the berth inside it when that is free; at a wharf, at anchor (or squeezed in) just its own berth
  const take = (id, b) => {
    out[id] = b.id; used.add(b.id);
    if (big(id) && PIER_ID.test(b.id)) { const i = innerOf(pier, b); if (i && !used.has(i.id)) used.add(i.id); }
  };
  const prevOf = id => { const v = Object.prototype.hasOwnProperty.call(prev || {}, id) ? prev[id] : undefined; return typeof v === 'string' ? byId.get(v) : undefined; };
  // kept berths (pier and wharf only): smaller ships first (they hold one berth each), then brigs, which keep a pier head
  // only while the berth inside it is free too (an older assignment may have put a ship there); otherwise they are placed
  // afresh
  for (const id of ids) { const b = prevOf(id); if (!big(id) && alongside(b) && free(b)) take(id, b); }
  for (const id of ids) {
    const b = prevOf(id);
    if (!big(id) || !alongside(b) || !free(b)) continue;
    const i = PIER_ID.test(b.id) ? innerOf(pier, b) : null;
    if (!i || free(i)) take(id, b);
  }
  const firstFree = list => list.find(free);
  // the rest, in order: a pier or wharf berth that fits; those that must wait go to anchor after, each back to its own
  // anchor berth when that is free (no shuffle among the waiting), then to the first free one; a brig with no anchor
  // left squeezes onto any free pier berth
  const waiting = [];
  for (const id of ids) {
    if (out[id]) continue;
    const b = big(id)
      ? firstFree(wharf) ?? heads.find(h => free(h) && (!innerOf(pier, h) || free(innerOf(pier, h)))) ?? pier.find(b => free(b) && free(innerOf(pier, b)))
      : firstFree(plain) ?? firstFree(insides) ?? firstFree(heads) ?? firstFree(wharf);
    if (b) take(id, b); else waiting.push(id);
  }
  for (const id of waiting) { const p = prevOf(id); if (p && !alongside(p) && free(p)) take(id, p); }
  for (const id of waiting) {
    if (out[id]) continue;
    const b = firstFree(atAnchor) ?? (big(id) ? firstFree(pier) : undefined);
    if (b) take(id, b);
  }
  return out;
}

// parity: world.central-square
// The central square's dressing (classic web/src/world.js): a big tree in the middle and a lantern on each of the four
// corners. The layout names the square as a 'square' site (layout/square.js); this plan places the objects in it.
function squarePlan({ site }) {
  const { x, y, w, h } = site.rect, cx = x + (w >> 1), cy = y + (h >> 1);
  const objects = [{ id: 'bigtree', kind: 'tree', model: 'tree', tx: cx, ty: cy, w: 1, h: 1, z: 40, walk: 'block', variant: 3 }];
  [[x, y], [x + w - 1, y], [x, y + h - 1], [x + w - 1, y + h - 1]].forEach(([tx, ty], i) =>
    objects.push({ id: `lantern${i}`, kind: 'prop', model: 'lamp', tx, ty, w: 1, h: 1, z: 34, walk: 'block', variant: 0 }));
  return { objects, nodes: { centre: { tx: cx, ty: cy + 1 } }, berths: [] };
}

// An island's jetty (layout/islands.js, the separate layout): a plank pier off the ring road into the island's cove, a
// bollard on each corner of its end and a skiff moored beside it. Its berths take the island's open PRs as ships, as the
// harbour does (the jetty `takes` the PRs that name the harbour; the site's owner keeps them to their own island): one
// along the west side of the pier, then the anchorage in the open water south of the island (JETTY_ANCHORS, two staggered
// rows), JETTY_BERTHS in all. The layout drops the anchorage slots a hull would put on land (site data.anchors: the
// indices that are clear); berth ids keep the slot index, so a hull keeps its berth when another slot is dropped. A PR
// past them takes no berth (the host counts it).
/** [dx, dy] from the pier's west column and the first row past the island, in fill order: row 0 out from the pier, then
 *  row 1 (4 rows further out, offset half a pitch so its hulls lie between those of row 0). */
export const JETTY_ANCHORS = Object.freeze([
  ...[3, -3, 6, -6, 9, -9, 12, -12, 15, -15, 18, -18].map(dx => Object.freeze([dx, 0])),
  ...[1, -2, 4, -5, 7, -8, 10, -11, 13, -14, 16, -17].map(dx => Object.freeze([dx, 4])),
]);
export const JETTY_BERTHS = 1 + JETTY_ANCHORS.length;
/** The anchorage slots in use: data.anchors (the layout's clear slot indices, in order) when it is a list of slot
 *  indices, else every slot. */
const anchorSlots = list => (Array.isArray(list) && list.every(i => Number.isInteger(i) && i >= 0 && i < JETTY_ANCHORS.length)
  ? [...new Set(list)] : JETTY_ANCHORS.map((_, i) => i));
function jettyPlan({ site }) {
  const d = site.data && typeof site.data === 'object' ? site.data : {};
  const cx = Number.isInteger(d.cx) ? d.cx : site.anchor.tx, foot = Number.isInteger(d.foot) ? d.foot : site.anchor.ty;
  const len = Number.isInteger(d.len) ? d.len : site.rect.h, end = foot + len;
  const sea = Number.isInteger(d.sea) && d.sea > end ? d.sea : end + 1;
  const objects = [
    { id: 'pier', kind: 'venue', model: 'pier', tx: cx, ty: foot + 1, w: PIER_W, h: len, z: 0, walk: 'floor', deck: true, variant: (cx + foot) & 3 },
    { id: 'bol.w', kind: 'prop', model: 'bollard', tx: cx, ty: end, w: 1, h: 1, z: 6, walk: 'floor', variant: 0 },
    { id: 'bol.e', kind: 'prop', model: 'bollard', tx: cx + 1, ty: end, w: 1, h: 1, z: 6, walk: 'floor', variant: 0 },
    { id: 'skiff', kind: 'prop', model: 'skiff', tx: cx + 2, ty: foot + 1, w: 1, h: Math.min(3, len), z: 0, walk: 'floor', variant: 1 },
  ];
  const berths = [{ id: 'jw', tx: cx - 1, ty: foot + 1, face: MOOR_FACE },
    ...anchorSlots(d.anchors).map(i => ({ id: `ja${i}`, tx: cx + JETTY_ANCHORS[i][0], ty: sea + JETTY_ANCHORS[i][1], face: MOOR_FACE }))];
  return { objects, nodes: { foot: { tx: cx, ty: foot }, end: { tx: cx, ty: end } }, berths };
}

export const VENUES = { harbour: { level, plan, assign, shrinkAfterMs: SHRINK_MS }, square: { level: () => 1, plan: squarePlan },
  jetty: { level: () => 1, plan: jettyPlan, takes: ['harbour'] } };
