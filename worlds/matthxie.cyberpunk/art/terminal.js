// The container terminal of a settlement's harbour (look only; port.js terminal(), index.js decor() and movers()). Laid out
// like a real one, in the frame of the quay: u along the edge (0 at the venue anchor), v inland (0 at the anchor's row, + away
// from the sea). From the sea inland:
//   - a breakwater in the sea past the outermost bays, a channel through its middle lit by two harbour lights and buoys;
//   - the quay edge along every bay at the edge (row 0), and on the apron behind it two crane rails per bay (the quay crane
//     of a held bay is the berth art's: it stands there only while a hull is moored; bay.js), a hookup (shore power and
//     fuel) per bay, a carrier stand under each crane, parked cranes (boom up) at the ends of the rails, the control tower;
//   - a lane along the quay (VA), then rows of container blocks (2 deep, LEN long, a lane across every LEN + 1 tiles so the
//     carriers can pass), a lane after each row; reefer blocks with power towers and yard gantry cranes in the back row;
//   - the security fence with the truck gate on the road into the terminal and the rail gate where the freight spur of
//     the monorail (monorail.js, plan.railhead) comes in to its terminus platform inside the fence.
// It grows with the settlement (district.js size: 0 neighbourhood, 1 town, 2 city): more blocks, rows, reefers, gantries,
// carriers and buoys. Ship count is the berth art's: a crane and its lines per held bay at the edge.
// Pure and deterministic: a function of the world, the settlement and the ground; memoised per ground and settlement.
const key = (x, y) => `${x},${y}`;
const SEA = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const LOW = new Set(['tree', 'prop', 'decal']);

/** The quay frame of a venue whose bays face `face`: tile <-> (u, v). */
export function frameOf(ven, face) {
  const S = SEA[face & 3], A = face & 1 ? [1, 0] : [0, 1];
  const T = (u, v) => [ven.tx + u * A[0] - v * S[0], ven.ty + u * A[1] - v * S[1]];
  const UV = (x, y) => { const dx = x - ven.tx, dy = y - ven.ty; return [dx * A[0] + dy * A[1], -(dx * S[0] + dy * S[1])]; };
  const rect = (u0, v0, nu, nv) => { const p = T(u0, v0), q = T(u0 + nu - 1, v0 + nv - 1); return { tx: Math.min(p[0], q[0]), ty: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]) + 1, h: Math.abs(q[1] - p[1]) + 1 }; };
  return { face: face & 3, T, UV, rect, dir: A[0] ? 'x' : 'y', across: A[0] ? 'y' : 'x', inward: (face & 3) * 2 };
}

/** This world's quay berths (art.craft.quay, engine/world/quay.js): alongside the edge, so a hull lies parallel to the quay. */
export const QUAY = Object.freeze({ kinds: Object.freeze(['jetty']), reach: 20, pitch: 4, rows: 4, along: true });
const alongBay = b => QUAY.along && /^q\d+\./.test(String(b?.id));
/** The seaward facing of a berth (a bay alongside runs along the edge: seaward is its facing + 1). */
export const seaOf = b => (alongBay(b) ? ((b.face | 0) + 1) & 3 : (b.face | 0) & 3);
/** The tile of a berth's bay nearest the land (its land end; the middle tile of a bay alongside). */
export const landEndOf = b => {
  const f = (b.face | 0) & 3;
  if (alongBay(b)) return f & 1 ? [b.tx, b.ty + 1] : [b.tx + 1, b.ty];
  return f === 2 ? [b.tx + 2, b.ty] : f === 3 ? [b.tx, b.ty + 2] : [b.tx, b.ty];
};
/** How far a bay reaches past its land end (v) and to each side of it (u), in the quay frame. */
export const bayReach = b => (alongBay(b) ? { du: 1, dv: 0 } : { du: 0, dv: 2 });

const lowMemo = new WeakMap();
/** Tiles that hold only low objects of the world (trees, props, decals; no venue's or PR's): a terminal may pave them. */
function lowTiles(world) {
  let m = lowMemo.get(world);
  if (m) return m;
  const all = new Map();
  for (const o of world?.objects?.values?.() ?? []) {
    const low = LOW.has(o.kind) && o.data?.venue == null && o.data?.owner !== 'pr';
    for (let j = 0; j < Math.max(1, o.h | 0); j++) for (let i = 0; i < Math.max(1, o.w | 0); i++) {
      const k = key((o.tx | 0) + i, (o.ty | 0) + j);
      all.set(k, (all.get(k) ?? true) && low);
    }
  }
  m = new Set([...all].filter(([, low]) => low).map(([k]) => k));
  lowMemo.set(world, m);
  return m;
}

const memo = new WeakMap();
/** The terminal plan of a settlement, or null when its venue has no bays at the edge. */
export function terminalPlan(world, village, land, place, ven) {
  let byV = memo.get(land);
  if (!byV) memo.set(land, byV = new WeakMap());
  if (byV.has(village)) return byV.get(village);
  let r = null;
  try { r = plan(world, village, land, place, ven); } catch { r = null; }
  byV.set(village, r);
  return r;
}

function plan(world, village, land, place, ven) {
  const a = village?.area ?? village?.block, berths = Array.isArray(ven?.berths) ? ven.berths : [];
  if (!a || !berths.length) return null;
  // the bays at the edge: quay row 0, else (plan berths) those with land within 3 tiles of their land end
  let edge = berths.filter(b => /^q0\./.test(String(b.id)));
  if (!edge.length) edge = berths.filter(b => { const [x, y] = landEndOf(b), [dx, dy] = SEA[seaOf(b)]; for (let k = 1; k <= 3; k++) if (!land.water(x - dx * k, y - dy * k)) return true; return false; });
  if (!edge.length) return null;
  const faces = [0, 0, 0, 0];
  for (const b of edge) faces[seaOf(b)]++;
  const face = faces.indexOf(Math.max(...faces)), F = frameOf(ven, face), { T, UV, rect } = F;
  edge = edge.filter(b => seaOf(b) === face);
  const all = berths.filter(b => seaOf(b) === face);
  // the quay built out over the water behind the bays at the edge (a straight line alongside a ragged coast): from one tile
  // of water off the hull row inland to the land, across the bays' span; from here on it is land to the terminal
  const built = new Set();
  if (edge.some(alongBay)) {
    const wet0 = new Set();
    for (const b of all) { const [lu, lv] = UV(...landEndOf(b)), r = bayReach(b); for (let du = -1 - r.du; du <= 1 + r.du; du++) for (let dv = -1 - r.dv; dv <= 1; dv++) wet0.add(key(...T(lu + du, lv + dv))); }
    const ends = edge.map(b => UV(...landEndOf(b))), u0 = Math.min(...ends.map(e => e[0])) - 2, u1 = Math.max(...ends.map(e => e[0])) + 2;
    for (let u = u0; u <= u1; u++) {
      const vb = ends.reduce((p, q) => (Math.abs(q[0] - u) < Math.abs(p[0] - u) ? q : p))[1], run = [];
      let shore = false;
      for (let v = vb + 2; v <= vb + 8; v++) {
        const [x, y] = T(u, v), k = key(x, y);
        if (!land.water(x, y)) { shore = true; break; }
        if (land.used(x, y) || wet0.has(k)) break;
        run.push(k);
      }
      if (shore) for (const k of run) built.add(k);
    }
  }
  const water0 = land.water;
  land = { ...land, water: (x, y) => water0(x, y) && !built.has(key(x, y)) };
  const size = place.size | 0;
  const low = lowTiles(world);
  const inArea = (x, y) => x >= a.x && y >= a.y && x < a.x + a.w && y < a.y + a.h;
  const coast = (x, y) => !land.water(x, y) && (land.water(x, y - 1) || land.water(x + 1, y) || land.water(x, y + 1) || land.water(x - 1, y));
  const yardable = (x, y) => inArea(x, y) && !land.water(x, y) && !land.road(x, y) && !coast(x, y) && (!land.used(x, y) || low.has(key(x, y)));
  const Y = (u, v) => yardable(...T(u, v));

  const quayBerths = edge.map(b => { const [u, v] = UV(...landEndOf(b)); return { b, u, vb: v }; }).sort((p, q) => p.u - q.u);
  const uMin0 = quayBerths[0].u, uMax0 = quayBerths[quayBerths.length - 1].u;
  const vbAt = u => { let best = quayBerths[0], bd = Infinity; for (const q of quayBerths) { const d = Math.abs(q.u - u); if (d < bd) { bd = d; best = q; } } return best.vb; };
  const VA = Math.max(...quayBerths.map(q => q.vb)) + 6;
  const LEN = [4, 5, 6][size], margin = [4, 6, 8][size];
  const uLo = uMin0 - margin, uHi = uMax0 + margin;
  // block rows: as many as fit (most of the core span free up to the fence), at most [1, 2, 3] by size
  // (each row inside mostly free ground, never a street along it; the fence row free ground or the road in)
  const fits = rows => {
    const top = VA + 3 * rows + 1;
    for (let v = VA; v <= top; v++) {
      let ok = 0, n = 0;
      for (let u = uMin0; u <= uMax0; u++) { n++; const [x, y] = T(u, v); if (yardable(x, y) || (v === top && land.road(x, y) && !land.road(...T(u - 1, v)) !== !land.road(...T(u + 1, v)))) ok++; }
      if (!n || ok / n < 0.6) return false;
    }
    return true;
  };
  let rows = [1, 2, 3][size];
  while (rows > 1 && !fits(rows)) rows--;
  const FENCE = VA + 3 * rows + 1;
  // the coast tile of each column (the quay edge), from the sea inland
  const edgeAt = new Map();
  for (let u = uLo - 2; u <= uHi + 2; u++) for (let v = Math.min(...quayBerths.map(q => q.vb)) - 1; v < VA; v++) { const [x, y] = T(u, v); if (!land.water(x, y)) { edgeAt.set(u, v); break; } }

  const out = [], quay = new Set(), held = new Set(), reserved = new Set();
  const hold = r => { for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) held.add(key(r.tx + i, r.ty + j)); };
  const put = (model, r, extra = {}) => { hold(r); out.push({ model, tx: r.tx, ty: r.ty, w: r.w, h: r.h, z: 8, ...extra }); };
  const res = (u, v) => reserved.add(key(...T(u, v)));
  const isRes = (u, v) => reserved.has(key(...T(u, v)));

  // ---- gate: the road crossing the fence row nearest the anchor
  const roadRuns = [];
  for (let u = uLo, s = null; u <= uHi + 1; u++) {
    const r = u <= uHi && land.road(...T(u, FENCE));
    if (r && s === null) s = u;
    if (!r && s !== null) { roadRuns.push([s, u - 1]); s = null; }
  }
  roadRuns.sort((p, q) => Math.abs((p[0] + p[1]) / 2) - Math.abs((q[0] + q[1]) / 2) || p[0] - q[0]);
  const gate = roadRuns[0] ? { u0: roadRuns[0][0], u1: roadRuns[0][1] } : null;
  if (gate) for (let u = gate.u0 - 1; u <= gate.u1 + 1; u++) res(u, FENCE);

  // ---- railhead: a column beside the gate, from the fence to the lane along the quay, its terminus platform beside
  let railhead = null;
  const near = gate ? (gate.u0 + gate.u1) / 2 : 0, cands = [];
  for (let k = 3; k <= margin + 6; k++) cands.push(Math.round(near) - k - (gate ? Math.floor((gate.u1 - gate.u0) / 2) : 0), Math.round(near) + k + (gate ? Math.ceil((gate.u1 - gate.u0) / 2) : 0));
  for (const ur of cands) {
    if (ur < uLo + 1 || ur > uHi - 1) continue;
    let ok = true;
    for (let v = VA + 1; v <= FENCE && ok; v++) ok = Y(ur, v) && !isRes(ur, v);
    if (!ok) continue;
    const side = ur < near ? -1 : 1, pv = [VA + 1, VA + 2];
    if (!pv.every(v => Y(ur + side, v) && !isRes(ur + side, v))) continue;
    // out from the fence to the street, when one is near: the spur comes in over paved ground
    const ext = [];
    let street = null;
    for (let v = FENCE + 1; v <= FENCE + 4; v++) {
      const [x, y] = T(ur, v);
      if (land.road(x, y)) { street = [x, y]; break; }
      if (!inArea(x, y) || land.water(x, y) || (land.used(x, y) && !low.has(key(x, y)))) break;
      ext.push([x, y]);
    }
    const tiles = street ? [street, ...[...ext].reverse()] : [];
    for (let v = FENCE; v >= VA + 1; v--) { tiles.push(T(ur, v)); res(ur, v); }
    for (const v of pv) res(ur + side, v);
    const two = [T(ur, VA + 2), T(ur, VA + 1)], pl = pv.map(v => T(ur + side, v)), xs = [...two, ...pl].map(p => p[0]), ys = [...two, ...pl].map(p => p[1]);
    const alongX = !(face & 1), off = alongX ? pl[0][1] - two[0][1] : pl[0][0] - two[0][0];
    railhead = { tiles, gate: T(ur, FENCE), paved: street ? ext : [], d: F.inward, u: ur, station: { model: 'station', tx: Math.min(...xs), ty: Math.min(...ys), w: 2, h: 2, dir: alongX ? 'x' : 'y', v: off < 0 ? 1 : 0, tiles: [...two, ...pl], platform: pl } };
    break;
  }

  // ---- parked quay cranes at the ends of the crane rails, boom up
  const parked = [];
  const parkAt = u => { const vb = vbAt(u); for (let v = vb + 3; v <= vb + 5; v++) if (!Y(u, v) || isRes(u, v)) return null; return { u, vb }; };
  for (const [side, want] of [[1, size >= 0], [-1, size >= 1]]) {
    if (!want) continue;
    for (let k = 2; k <= 4; k++) { const p = parkAt(side > 0 ? uMax0 + k : uMin0 - k); if (p) { parked.push(p); for (let v = p.vb + 3; v <= p.vb + 5; v++) res(p.u, v); break; } }
  }
  // no room past the rails' ends: one parks on the rails between two bays (the lane of water between their hulls), nearest an end
  if (!parked.length) {
    const us = new Set(quayBerths.map(q => q.u)), lanes = [];
    for (const q of quayBerths) for (const d of [-2, 2]) if (us.has(q.u + 2 * d) && !us.has(q.u + d)) lanes.push(q.u + d);
    lanes.sort((p, q) => Math.min(uMax0 - p, p - uMin0) - Math.min(uMax0 - q, q - uMin0) || q - p);
    for (const u of lanes) { const p = parkAt(u); if (p) { parked.push(p); for (let v = p.vb + 3; v <= p.vb + 5; v++) res(p.u, v); break; } }
  }

  // ---- blocks: rows of LEN, lanes across every LEN + 1 tiles (aligned through every row)
  const gapCol = u => (((u - uLo) % (LEN + 1)) + LEN + 1) % (LEN + 1) === LEN;
  const blocks = [];
  for (let r = 0; r < rows; r++) {
    const v0 = VA + 1 + 3 * r;
    let s = null;
    const flush = e => { if (s !== null && e - s + 1 >= 2) blocks.push({ r, u0: s, n: e - s + 1, v0 }); s = null; };
    for (let u = uLo; u <= uHi + 1; u++) {
      const ok = u <= uHi && !gapCol(u) && Y(u, v0) && Y(u, v0 + 1) && !isRes(u, v0) && !isRes(u, v0 + 1);
      if (ok && s === null) s = u;
      if (!ok) flush(u - 1);
    }
  }
  // the control tower: 2x2 on the apron past the rails' end (else anywhere on the floor off the blocks; else in place of the
  // end of a front-row block nearest the rails), facing the bays
  const inBlock = (u, v) => blocks.some(k => v >= k.v0 && v <= k.v0 + 1 && u >= k.u0 && u < k.u0 + k.n);
  const free2 = (u, v) => { for (const [du, dv] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const [x, y] = T(u + du, v + dv); if (!yardable(x, y) || isRes(u + du, v + dv) || inBlock(u + du, v + dv) || (u + du >= uMin0 - 4 && u + du <= uMax0 + 4 && v + dv < VA)) return false; } return true; };
  const spots = [];
  for (let u = uLo; u < uHi; u++) for (let v = (edgeAt.get(u) ?? VA) + 1; v < FENCE - 1; v++) if (free2(u, v)) spots.push([u, v, Math.min(Math.abs(u - uMax0), Math.abs(u - uMin0)) + 2 * Math.max(0, v - VA + 2)]);
  spots.sort((p, q) => p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  let tower = spots[0] ? [spots[0][0], spots[0][1]] : null;
  if (!tower) {
    const ends = blocks.filter(k => k.r === 0 && k.n >= 4).flatMap(k => [[k, k.u0], [k, k.u0 + k.n - 2]])
      .map(([k, u]) => [k, u, Math.min(Math.abs(u - uMax0), Math.abs(u - uMin0))]).sort((p, q) => p[2] - q[2] || p[1] - q[1]);
    if (ends[0]) { const [k, u] = ends[0]; tower = [u, k.v0]; if (u === k.u0) k.u0 += 2; k.n -= 2; }
  }
  if (tower) for (const [du, dv] of [[0, 0], [1, 0], [0, 1], [1, 1]]) res(tower[0] + du, tower[1] + dv);
  const back = blocks.filter(k => k.r === rows - 1).sort((p, q) => Math.abs(p.u0 + p.n / 2 - near) - Math.abs(q.u0 + q.n / 2 - near) || p.u0 - q.u0);
  const reefers = new Set(size >= 1 ? back.slice(0, size).map(k => k.u0) : []);
  const blockTiles = new Set();
  for (const k of blocks) {
    const reef = k.r === rows - 1 && reefers.has(k.u0);
    k.reef = reef;
    const R = rect(k.u0, k.v0, k.n, 2);
    for (let j = 0; j < R.h; j++) for (let i = 0; i < R.w; i++) blockTiles.add(key(R.tx + i, R.ty + j));
  }
  // yard gantries over back-row blocks that are not reefers, their legs on the lanes either side
  const gantries = [];
  for (const k of back.filter(k => !k.reef && k.n >= 3)) {
    if (gantries.length >= [0, 1, 2][size]) break;
    const u = k.u0 + Math.floor(k.n / 2);
    if (!Y(u, k.v0 - 1) || !Y(u, k.v0 + 2)) continue;
    gantries.push({ u, v0: k.v0 - 1 });
  }

  // ---- floor: the apron, lanes and block beds; the quay edge on the coast tiles
  const maskAt = (x, y) => (land.water(x, y - 1) ? 1 : 0) | (land.water(x + 1, y) ? 2 : 0) | (land.water(x, y + 1) ? 4 : 0) | (land.water(x - 1, y) ? 8 : 0);
  const sea = F.face >= 2 ? 16 : 0;
  const berthU = new Set(quayBerths.map(q => q.u));
  for (let u = uLo - 1; u <= uHi + 1; u++) {
    const e = edgeAt.get(u);
    if (e === undefined) continue;
    for (let v = e; v < FENCE; v++) {
      const [x, y] = T(u, v);
      if (coast(x, y) && inArea(x, y)) {
        if (!quay.has(key(x, y)) && !land.used(x, y)) { quay.add(key(x, y)); out.push({ model: 'quay', tx: x, ty: y, v: maskAt(x, y), z: 2, floor: true }); }
        continue;
      }
      if (u < uLo || u > uHi || !yardable(x, y)) continue;
      let kind = 0, flags = 0;
      const inRail = u >= uMin0 - 4 && u <= uMax0 + 4, vb = vbAt(u);
      if (v < VA) {
        if (inRail && (v === vb + 3 || v === vb + 5)) kind = 4;
        else if (v === vb + 4 && berthU.has(u)) kind = 5;
        if (v === e + 1) flags |= 8;
      } else if ((v - VA) % 3 === 0) kind = gapCol(u) ? 3 : 1;
      else kind = blockTiles.has(key(x, y)) ? 6 : gapCol(u) ? 2 : 0;
      held.add(key(x, y));
      out.push({ model: 'yard', tx: x, ty: y, v: kind | flags | sea, dir: F.dir, z: 1, floor: true, clear: true });
    }
  }
  // the rest of the quay edge along the bays (beyond the terminal's span)
  for (const q of quayBerths) for (let k = 1; k <= 3; k++) {
    const [x, y] = T(q.u, q.vb + k);
    if (land.water(x, y)) continue;
    if (coast(x, y) && !quay.has(key(x, y)) && !land.used(x, y)) { quay.add(key(x, y)); out.push({ model: 'quay', tx: x, ty: y, v: maskAt(x, y), z: 2, floor: true }); }
    break;
  }

  // the built-out quay the apron and the quay edge above did not cover
  for (const k of built) if (!quay.has(k) && !held.has(k)) { const [x, y] = k.split(',').map(Number); quay.add(k); out.push({ model: 'quay', tx: x, ty: y, v: maskAt(x, y), z: 2, floor: true }); }

  // ---- static pieces
  for (const k of blocks) put('cblock', rect(k.u0, k.v0, k.n, 2), { dir: F.dir, v: (((k.u0 * 7 + k.v0 * 13) >>> 0) & 7) | (k.reef ? 8 : 0), clear: true });
  for (const gnt of gantries) put('rmg', rect(gnt.u, gnt.v0, 1, 4), { dir: F.dir, clear: true });
  for (const p of parked) put('sts', rect(p.u, p.vb + 3, 1, 3), { v: face, clear: true });
  for (const q of quayBerths) { const [x, y] = T(q.u, q.vb + 3); if (!land.water(x, y) && !land.road(x, y)) put('hookup', { tx: x, ty: y, w: 1, h: 1 }, { clear: true }); }
  if (tower) put('ctower', rect(tower[0], tower[1], 2, 2), { clear: true });
  // the fence and its gates
  const fenceOk = u => { const [x, y] = T(u, FENCE); return inArea(x, y) && !land.water(x, y) && !land.road(x, y) && (!land.used(x, y) || low.has(key(x, y))) && !isRes(u, FENCE); };
  for (let u = uLo, s = null; u <= uHi + 1; u++) {
    const ok = u <= uHi && fenceOk(u);
    if (ok && s === null) s = u;
    if (!ok && s !== null) { put('fence', rect(s, FENCE, u - s, 1), { dir: F.dir, clear: true }); s = null; }
  }
  if (gate) put('tgate', rect(gate.u0 - 1, FENCE, gate.u1 - gate.u0 + 3, 1), { dir: F.dir, v: 0 });
  if (railhead) {
    const [x, y] = railhead.gate;
    out.push({ model: 'tgate', tx: x, ty: y, w: 1, h: 1, z: 8, dir: F.dir, v: 1 });
    for (const [px, py] of railhead.paved) out.push({ model: 'yard', tx: px, ty: py, v: 2 | sea, dir: F.dir, z: 1, floor: true, clear: true });
  }

  // ---- breakwater, harbour lights and the channel
  const uA = Math.min(...all.map(b => UV(...landEndOf(b))[0] - bayReach(b).du)) - 2, uB = Math.max(...all.map(b => UV(...landEndOf(b))[0] + bayReach(b).du)) + 2;
  const vFar = Math.min(...all.map(b => UV(...landEndOf(b))[1] - bayReach(b).dv)), VB = vFar - 2;
  const uc = uA < 0 && uB > 0 ? 0 : Math.round((uA + uB) / 2);
  const bayRing = new Set();
  for (const b of all) {
    const [lu, lv] = UV(...landEndOf(b)), r = bayReach(b);
    for (let du = -1 - r.du; du <= 1 + r.du; du++) for (let dv = -1 - r.dv; dv <= 1; dv++) bayRing.add(key(...T(lu + du, lv + dv)));
  }
  const wet = (u, v) => { const [x, y] = T(u, v); return land.water(x, y) && !bayRing.has(key(x, y)) && !quay.has(key(x, y)); };
  const bw = new Map();   // tile -> 'breakwater' | 'beacon'
  const addBw = (u, v, model = 'breakwater', extra = 0) => { if (wet(u, v)) bw.set(key(...T(u, v)), { model, extra, xy: T(u, v) }); };
  for (let u = uA; u <= uB; u++) {
    if (Math.abs(u - uc) <= 1) continue;
    addBw(u, VB, Math.abs(u - uc) === 2 ? 'beacon' : 'breakwater', Math.abs(u - uc) === 2 ? (u < uc ? 1 : 0) : 0);
  }
  if (size >= 1) for (const u of [uA, uB]) for (let v = VB + 1; v < VA; v++) { if (!wet(u, v)) break; addBw(u, v); }
  const isBw = (x, y) => bw.has(key(x, y));
  let n = 0;
  for (const [, t] of bw) {
    const [x, y] = t.xy;
    if (t.model === 'beacon') { out.push({ model: 'beacon', tx: x, ty: y, w: 1, h: 1, z: 2, v: t.extra }); continue; }
    const m = (isBw(x, y - 1) ? 1 : 0) | (isBw(x + 1, y) ? 2 : 0) | (isBw(x, y + 1) ? 4 : 0) | (isBw(x - 1, y) ? 8 : 0);
    out.push({ model: 'breakwater', tx: x, ty: y, w: 1, h: 1, z: 2, v: m | ((n++ % 4 === 1) ? 16 : 0), floor: true });
  }
  // the channel: pairs of buoys leading out from the gap, a line of channel lights on its axis
  for (let k = 1; k <= [1, 2, 3][size]; k++) {
    for (const [du, red] of [[-1, 1], [1, 0]]) { const [x, y] = T(uc + du, VB - 2 * k); if (land.water(x, y)) out.push({ model: 'buoy', tx: x, ty: y, w: 1, h: 1, z: 2, v: red }); }
  }
  for (let v = VB - 1; v >= VB - 2 * [1, 2, 3][size]; v -= 2) { const [x, y] = T(uc, v); if (land.water(x, y) && !bayRing.has(key(x, y))) out.push({ model: 'buoy', tx: x, ty: y, w: 1, h: 1, z: 1, v: 2, floor: true }); }

  // ---- the tiles the monorail must keep off (all but the railhead's), and the movers' routes
  const tiles = new Set(quay);
  for (const o of out) for (let j = 0; j < (o.h ?? 1); j++) for (let i = 0; i < (o.w ?? 1); i++) tiles.add(key(o.tx + i, o.ty + j));
  if (railhead) { for (const t of railhead.tiles) tiles.delete(key(...t)); for (const t of railhead.station.platform) tiles.delete(key(...t)); }
  const C = (u, v) => { const [x, y] = T(u, v); return [x + 0.5, y + 0.5]; };
  const floor = (u, v) => { const [x, y] = T(u, v); return held.has(key(x, y)) && !blockTiles.has(key(x, y)); };
  // carriers: from a lane between the front-row blocks to the stand under a crane, in the bays' fill order
  const carriers = [], order = new Map(berths.map((b, i) => [b.id, i]));
  const targets = [...quayBerths].sort((p, q) => (order.get(p.b.id) ?? 0) - (order.get(q.b.id) ?? 0));
  const gaps = [];
  for (let u = uLo; u <= uHi; u++) if (gapCol(u) && floor(u, VA + 1) && floor(u, VA + 2)) gaps.push(u);
  for (const q of targets) {
    if (carriers.length >= [1, 2, 3][size] || !gaps.length) break;
    const ug = [...gaps].sort((p, r) => Math.abs(p - q.u) - Math.abs(r - q.u) || p - r)[0];
    const path = [];
    let ok = floor(ug, VA);
    for (let u = Math.min(ug, q.u); u <= Math.max(ug, q.u) && ok; u++) ok = floor(u, VA) || land.road(...T(u, VA));
    for (let v = q.vb + 4; v < VA && ok; v++) ok = floor(q.u, v);
    if (!ok) continue;
    path.push(C(ug, VA + 2), C(ug, VA));
    if (ug !== q.u) path.push(C(q.u, VA));
    path.push(C(q.u, q.vb + 4));
    carriers.push(path);
  }
  const trolleys = gantries.map(gnt => [C(gnt.u, gnt.v0), C(gnt.u, gnt.v0 + 3)]);
  // a truck: down the road from the street outside, through the gate, along the back lane to the blocks and back
  let truck = null;
  if (gate && size >= 1) {
    const ug = gate.u0, outside = [];
    let v = FENCE + 1;
    for (; v <= FENCE + 14; v++) { const [x, y] = T(ug, v); if (!land.road(x, y)) break; outside.push([x, y]); }
    // a street that crosses at the gate: come in along it, from the side with more of it
    if (outside.length && outside.length < 4) {
      const vs = v - 1, run = du => { const r = []; for (let k = 1; k <= 6; k++) { const t = T(ug + du * k, vs); if (!land.road(...t)) break; r.push(t); } return r; };
      const l = run(-1), r = run(1), side = r.length > l.length ? r : l;
      outside.push(...side);
    }
    const inside = [T(ug, FENCE), T(ug, FENCE - 1)];
    for (let k = 1; k <= LEN + 1; k++) { if (!floor(ug - k, FENCE - 1)) break; inside.push(T(ug - k, FENCE - 1)); }
    if (outside.length >= 2 && inside.length >= 4) truck = [...outside.reverse(), ...inside];
  }
  return { face, frame: F, VA, FENCE, rows, out, quay, built, tiles, railhead, carriers, trolleys, truck };
}
