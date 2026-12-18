// Quay berths (FEATURES 'venues.quay'): a venue's berths in rows along the edge of its land, in place of the berths its plan
// gives. Pure, no DOM, no random draw: a function of the venue site and the built grid, so a world that turns it on keeps
// its parent's layout tile for tile (it moves no tile and no object; only where the venue's hulls lie).
//
// QuaySpec (plain data; a world's art.craft.quay, or a VenueDef's quay, engine/mod/api.js):
//   { kinds?: string[], reach?: 1..32 (8), pitch?: 1..8 (2), rows?: 1..4 (2), along?: boolean (false) }
//   kinds: the venue kinds it moors (absent: every kind; ignored on a VenueDef, which is one kind); reach: how far each way
//   from the venue anchor, in tiles along the edge, a bay may lie; pitch: tiles from one bay to the next along the edge
//   (2 leaves a clear lane of water beside every bay); rows: rows of bays (row 0 along the edge, each next row in a
//   straight line just past the one before); along: every bay lies alongside the edge (parallel to it), not out from it.
//
// Geometry. Seaward is the venue anchor toward the centre of its rect, on the dominant axis (as the token behaviours
// read it). A bay is BAY_SPAN tiles long on that axis (one hull and its margins), one tile wide, at an offset o along the
// edge (0, -pitch, +pitch, -2 pitch, ...). Row 0: going seaward from the anchor's row, the bay starts on the first free
// water tile, which must follow a land tile (the edge; not a deck or an object over water), within QUAY_DEPTH tiles.
// Row 0 does not touch the edge: QUAY_GAP tiles of open water lie between the edge and the bay (the quay's wall face
// hangs over the first water row on screen), and when the tiles round that slot are not all open water the bay may lie
// up to one tile further out. Row k: every offset on the line one tile past the farthest end of row k - 1. Every tile of
// a bay must be free water, and every tile round it (the ring one tile wide, corners too) open water: no land (so no quay),
// deck, road or object; another bay in the ring is fine (the lanes between bays). A slot that fails is skipped.
// A berth { id: 'q<row>.<o>', tx, ty, face } names the bay's north corner tile (its smallest x and y), face = seaward
// (bow out to sea: 0 +x, 1 +y, 2 -x, 3 -y); the hull lies on the bay's middle (BAY_SPAN / 2 along the face axis).
// Berths come in fill order: row 0 from the anchor outwards, then row 1, ...
//
// Along (spec.along). A bay is BAY_SPAN tiles along the edge, centred on its offset o, one tile wide. Row 0 is one straight
// line: the distance out at which most offsets would lie as across; on it, every offset whose BAY_SPAN columns all meet
// the land over open water (no deck or object) within QUAY_DEPTH + QUAY_GAP + QUAY_SLIDE tiles. On a ragged coast more
// open water than QUAY_GAP may lie between a bay and the land; a world may build its quay out over it. Row k lies one lane
// of water past row k - 1. The ring rule is the same; a slot that overlaps a bay of this venue is skipped (pitch below
// BAY_SPAN). face = the seaward facing turned a quarter back (seaward = face + 1, mod 4), so the bay runs along its face
// axis as bayTiles reads it, and the quay side of a bay is facing face + 3.

export const BAY_SPAN = 3;
export const QUAY_DEPTH = 6;
export const QUAY_GAP = 1;      // open water tiles between the land edge and a row-0 bay
export const QUAY_SLIDE = 1;    // how much further out a row-0 bay may lie when the slot at the gap is not clear
export const QUAY_DEFAULTS = Object.freeze({ reach: 8, pitch: 2, rows: 2 });
const LIMITS = { reach: [1, 32], pitch: [1, 8], rows: [1, 4] };
const KIND_RE = /^[a-z][a-z0-9_-]{0,31}$/;

const own = (o, k) => { const d = Object.getOwnPropertyDescriptor(o, k); return d && 'value' in d ? d.value : undefined; };
const plainObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)
  && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);

/** A clean, frozen QuaySpec, and what was wrong with it ({ spec: null } when it is not an object).
 * @returns {{ spec: { kinds: string[]|null, reach: number, pitch: number, rows: number }|null, problems: string[] }} */
export function cleanQuay(raw) {
  const problems = [];
  if (raw == null) return { spec: null, problems };
  if (!plainObj(raw)) return { spec: null, problems: ['quay must be a plain object { kinds?, reach?, pitch?, rows?, along? }'] };
  const spec = { kinds: null, ...QUAY_DEFAULTS };
  for (const k of Object.keys(LIMITS)) {
    const v = own(raw, k), [lo, hi] = LIMITS[k];
    if (v === undefined) continue;
    if (Number.isInteger(v) && v >= lo && v <= hi) spec[k] = v;
    else problems.push(`quay.${k} must be an integer ${lo}..${hi}; the default ${QUAY_DEFAULTS[k]} is used`);
  }
  const along = own(raw, 'along');
  if (along === true) spec.along = true;
  else if (along !== undefined && along !== false) problems.push('quay.along must be true or false; false is used');
  const kinds = own(raw, 'kinds');
  if (kinds !== undefined) {
    if (Array.isArray(kinds) && kinds.every(k => typeof k === 'string' && KIND_RE.test(k))) spec.kinds = [...kinds];
    else problems.push('quay.kinds must be an array of venue kind names; every kind is moored');
  }
  for (const k of Object.keys(raw)) if (!['kinds', 'along', ...Object.keys(LIMITS)].includes(k)) problems.push(`quay: unknown key ${JSON.stringify(k).slice(0, 40)}; ignored`);
  return { spec: Object.freeze({ ...spec, kinds: spec.kinds && Object.freeze(spec.kinds) }), problems };
}

/** Unit step from the venue anchor toward its rect centre, on the dominant axis (+y on a tie or without a rect). */
export function seawardOf(anchor, rect) {
  if (!rect) return { dx: 0, dy: 1 };
  const cx = rect.x + rect.w / 2 - (anchor.tx + 0.5), cy = rect.y + rect.h / 2 - (anchor.ty + 0.5);
  if (Math.abs(cx) > Math.abs(cy)) return { dx: Math.sign(cx), dy: 0 };
  return { dx: 0, dy: cy < 0 ? -1 : 1 };
}
const FACE = d => (d.dx > 0 ? 0 : d.dy > 0 ? 1 : d.dx < 0 ? 2 : 3);

/** The tiles of a berth's bay: BAY_SPAN tiles from its north corner along its face axis. */
export function bayTiles(b) {
  const out = [];
  for (let i = 0; i < BAY_SPAN; i++) out.push((b.face & 1) ? [b.tx, b.ty + i] : [b.tx + i, b.ty]);
  return out;
}

/**
 * The berths of one venue along its edge.
 * @param {{ anchor: { tx: number, ty: number }, rect?: { x: number, y: number, w: number, h: number } }} site
 * @param {{ free: (tx: number, ty: number) => boolean, land: (tx: number, ty: number) => boolean,
 *   open?: (tx: number, ty: number) => boolean }} tiles free: a tile of open water no one holds (in the grid); land: a tile
 *   of land (in the grid, not of a water class); open: open water (no land, deck, road or object; a bay is fine; default:
 *   not land)
 * @param {{ reach: number, pitch: number, rows: number, along?: boolean }} spec a cleanQuay spec
 * @returns {Array<{ id: string, tx: number, ty: number, face: number }>} in fill order
 */
export function quayBerths({ anchor, rect }, { free, land, open = (x, y) => !land(x, y) }, spec) {
  const d = seawardOf(anchor, rect), e = d.dy ? { x: 1, y: 0 } : { x: 0, y: 1 }, face = FACE(d);
  const at = (o, s) => [anchor.tx + e.x * o + d.dx * s, anchor.ty + e.y * o + d.dy * s];
  if (spec.along) return alongBerths(at, { free, land, open }, spec, (face + 3) & 3);
  const clear = (o, s) => {
    for (let i = 0; i < BAY_SPAN; i++) if (!free(...at(o, s + i))) return false;
    for (let i = -1; i <= BAY_SPAN; i++) for (let j = -1; j <= 1; j++) if ((j || i < 0 || i >= BAY_SPAN) && !open(...at(o + j, s + i))) return false;
    return true;
  };
  const offsets = [0];
  for (let k = spec.pitch; k <= spec.reach; k += spec.pitch) offsets.push(-k, k);
  const out = [];
  const add = (row, o, s) => {
    const [x0, y0] = at(o, s), [x1, y1] = at(o, s + BAY_SPAN - 1);
    out.push({ id: `q${row}.${o}`, tx: Math.min(x0, x1), ty: Math.min(y0, y1), face });
  };
  // row 0: each bay QUAY_GAP tiles past the first open water at the edge (or up to QUAY_SLIDE further), over open water
  let far = -1;
  for (const o of offsets) {
    for (let s = 1; s <= QUAY_DEPTH; s++) {
      if (!free(...at(o, s))) continue;
      if (land(...at(o, s - 1))) {
        for (let t = s; t <= s + QUAY_GAP + QUAY_SLIDE; t++) {
          if (!open(...at(o, t))) break;
          if (t >= s + QUAY_GAP && clear(o, t)) { add(0, o, t); far = Math.max(far, t + BAY_SPAN - 1); break; }
        }
      }
      break;
    }
  }
  // the next rows: a straight line just past the row before
  for (let row = 1; row < spec.rows && far >= 0; row++) {
    const s = far + 1;
    let any = false;
    for (const o of offsets) if (clear(o, s)) { add(row, o, s); any = true; }
    if (!any) break;
    far = s + BAY_SPAN - 1;
  }
  return out;
}

// spec.along: bays parallel to the edge (see Along above)
function alongBerths(at, { free, land, open }, spec, face) {
  const H = BAY_SPAN >> 1, mine = new Set(), k = (x, y) => `${x},${y}`;
  const clear = (o, s) => {
    for (let j = -H; j <= H; j++) { const [x, y] = at(o + j, s); if (!free(x, y) || mine.has(k(x, y))) return false; }
    for (let j = -H - 1; j <= H + 1; j++) for (let i = -1; i <= 1; i++) if ((i || Math.abs(j) > H) && !open(...at(o + j, s + i))) return false;
    return true;
  };
  const offsets = [0];
  for (let q = spec.pitch; q <= spec.reach; q += spec.pitch) offsets.push(-q, q);
  const out = [];
  const add = (row, o, s) => {
    const [x0, y0] = at(o - H, s), [x1, y1] = at(o + H, s);
    out.push({ id: `q${row}.${o}`, tx: Math.min(x0, x1), ty: Math.min(y0, y1), face });
    for (let j = -H; j <= H; j++) mine.add(k(...at(o + j, s)));
  };
  // row 0: one straight line, where most offsets would lie as across (QUAY_GAP past the first open water in the offset's
  // own column, or up to QUAY_SLIDE further; the larger on a tie), then every offset on that line whose columns all meet
  // the land over open water within QUAY_DEPTH + QUAY_GAP + QUAY_SLIDE tiles of it
  const want = new Map();
  for (const o of offsets) {
    for (let s = 1; s <= QUAY_DEPTH; s++) {
      if (!free(...at(o, s))) continue;
      if (land(...at(o, s - 1))) {
        for (let t = s; t <= s + QUAY_GAP + QUAY_SLIDE; t++) {
          if (!open(...at(o, t))) break;
          if (t >= s + QUAY_GAP && clear(o, t)) { want.set(t, (want.get(t) | 0) + 1); break; }
        }
      }
      break;
    }
  }
  let far = -1;
  if (want.size) {
    const line = [...want].sort((p, q) => q[1] - p[1] || q[0] - p[0])[0][0];
    const reach = QUAY_DEPTH + QUAY_GAP + QUAY_SLIDE;
    const meetsLand = (o, j) => {
      for (let k = 1 + QUAY_GAP; k <= reach; k++) { if (land(...at(o + j, line - k))) return true; if (!open(...at(o + j, line - k))) return false; }
      return false;
    };
    for (const o of offsets) {
      let ok = clear(o, line);
      for (let j = -H; j <= H && ok; j++) ok = meetsLand(o, j);
      if (ok) { add(0, o, line); far = line; }
    }
  }
  for (let row = 1; row < spec.rows && far >= 0; row++) {
    const s = far + 2;
    let any = false;
    for (const o of offsets) if (clear(o, s)) { add(row, o, s); any = true; }
    if (!any) break;
    far = s;
  }
  return out;
}
