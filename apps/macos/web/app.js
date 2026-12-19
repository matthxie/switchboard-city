// The page side of the macOS app: keeps the roster the app sends (only changes), runs the Switchboard adapter and the
// village. Summaries, branches and repos never reach the page; a click sends the agent id back to the app. Island files
// come as { handle: { name?, world? } } and ships as { handle: [{ id, state }] }: pull request titles and repos stay in
// the app (its detail strip shows them for a selection).
import { createVillage, memoryStore, listWorlds } from './pkg/index.js';
import switchboard, { trafficEdges } from './pkg/adapters/switchboard/index.js';
import createTrafficOverlay from './pkg/overlays/message-traffic/index.js';


// Every 2D canvas of this page is CPU-backed (willReadFrequently). In WebKit, a sprite raster (CPU-backed already) drawn
// into a GPU canvas is copied and uploaded on each draw, and a Map tile bake drawing GPU ground chunks into a CPU tile
// reads them back: measured at Map zoom, the GPU process went from 13-100% CPU to about 5%, at the same memory.
for (const C of [globalThis.HTMLCanvasElement, globalThis.OffscreenCanvas]) {
  const P = C?.prototype, get = P?.getContext;
  if (get) P.getContext = function (kind, opts) { return get.call(this, kind, kind === '2d' ? { ...opts, willReadFrequently: true } : opts); };
}
const post = msg => globalThis.webkit?.messageHandlers?.sb?.postMessage(msg);
const params = new URLSearchParams(location.search);
const fps = Number(params.get('fps') ?? 4);
// The movers' own rate (the monorail's cars between two ambient frames; the app's Motion setting): the app sends 0 while
// the window is behind another app, so they then move with the ambient frames only.
const moverFps = Number(params.get('moverFps') ?? 0);
// The app's frame rate (key window: FPS; behind: FPSBackground) runs only while someone is looking: for IDLE_MS after
// the last pointer, wheel or key input, roster change or focus. After that the village draws only on a change, so a
// window left open costs about nothing. ?idle=0 keeps the rate.
const IDLE_MS = Number(params.get('idle') ?? 30) * 1000;
let wantFps = fps, idleTimer = 0, idleNow = false;
function awake() {
  if (!IDLE_MS) return;
  clearTimeout(idleTimer);
  if (idleNow) { idleNow = false; village?.setFps(wantFps); }
  if (wantFps > 0) idleTimer = setTimeout(() => { idleTimer = 0; idleNow = true; village?.setFps(0); }, IDLE_MS);
}
for (const ev of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(ev, awake, { passive: true });

// The village store (camera, town seed, island placements) lives in the app's preferences: the app puts the saved
// values in globalThis.sbStore before this module runs, and set() sends each change back. ?store=memory (fixtures)
// keeps nothing.
function appStore(saved) {
  const vals = new Map(Object.entries(saved ?? {}));
  return {
    get(k, fallback) { if (!vals.has(k)) return fallback; try { return JSON.parse(vals.get(k)); } catch { return fallback; } },
    set(k, v) { const j = JSON.stringify(v); if (vals.get(k) === j) return; vals.set(k, j); post({ store: { k, v: j } }); },
  };
}
const store = params.get('store') === 'memory' ? memoryStore() : appStore(globalThis.sbStore);

const sessions = new Map();   // id -> { id, e, h, s, b }
let exchanges = [], edges = [], warnings = [], village = null, lastNow = null;
const worldWarnings = [];   // the village's own warnings (a town clamped to its plot): the last few
let islands = {}, prs = {};   // from the app's GitHub reads

// worlds: the island files' worlds through the adapter's existing input, for adapters that do not read islands yet.
const input = () => {
  const worlds = {};
  for (const [h, i] of Object.entries(islands)) if (typeof i?.world === 'string' && i.world) worlds[h] = i.world;
  return {
    sessions: [...sessions.values()].map(s => ({ engineerHandle: s.e, handle: s.h, status: s.s, lastHeartbeat: s.b })),
    exchanges, worlds, islands, prs,
  };
};

function draw() {
  const roster = input(), w = [];
  edges = trafficEdges(roster);
  lastNow = Date.now();
  try { village.update(switchboard.toSnapshot(roster, { now: lastNow, islands: true, onWarning: m => w.push(m) })); }
  catch (e) { w.push(`roster not drawn: ${e.message}`); }
  warnings = w;
}

try {
  village = createVillage({
    worlds() { return JSON.stringify(listWorlds().map(w => ({ id: w.id, name: w.name ?? w.id }))); },
  select(id) { village.setSelected(id, { pan: false }); post({ select: id ?? null }); },
    activate() {},
  }, { fps, moverFps, store, memory: 'low', zooms: 'fine', onWarning: m => { worldWarnings.push(m); worldWarnings.splice(0, worldWarnings.length - 5); }, traffic: createTrafficOverlay({ edges: () => edges }) });
} catch (e) { warnings.push(`village failed to start: ${e.message}`); }

// + = - 0 step the zoom ladder and refit (with Command they are the View menu's, sent through sb.zoomStep / sb.fit);
// 1-9 fly to the islands in name order
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !/^[-+=0-9]$/.test(e.key)) return;
  e.preventDefault();
  village?.key(e.key);
});

globalThis.sb = {
  apply(d) {
    // a heartbeat alone redraws but does not wake the animation
    let seen = !!(d.remove?.length || d.exchanges || d.islands || d.prs);
    for (const id of d.remove ?? []) sessions.delete(id);
    for (const s of d.upsert ?? []) { if (sessions.get(s.id)?.s !== s.s) seen = true; sessions.set(s.id, s); }
    if (d.exchanges) exchanges = d.exchanges;
    if (d.islands) islands = d.islands;
    if (d.prs) prs = d.prs;
    draw();
    if (seen) awake();
  },
  setActive(on) { village?.setActive(on); if (on) awake(); },
  setFps(n) { wantFps = n; idleNow = false; village?.setFps(n); awake(); },
  setMoverFps(n) { village?.setMoverFps?.(n); },
  release() { village?.release?.(); },
  drawNow() { return village?.drawNow?.() ?? 0; },   // scity png: the current camera's pixels, also while the window is covered

  // scity (the app's inspection CLI). Computed only when asked.
  scene() {
    const d = village?.describe?.() ?? {};
    const status = id => sessions.get(id)?.s ?? null;
    return JSON.stringify({
      v: 1, camera: d.camera, viewport: d.viewport, layout: d.layout, lastSnapshotAt: lastNow, selected: d.selected ?? null,
      islands: (d.projects ?? []).map(p => ({ handle: p.name, tiles: p.tiles, rect: p.rect, accent: p.accent,
        label: p.label ?? null, world: p.world ?? islands[p.name]?.world ?? null,
        ships: typeof p.prs === 'number' ? p.prs : (prs[p.name]?.length ?? 0), shipsFrom: typeof p.prs === 'number' ? 'describe' : 'sent',
        shipsSent: (prs[p.name] ?? []).filter(x => (x?.state ?? 'open') === 'open').length,
        berths: p.berths ?? [], ...(p.art ? { art: p.art } : {}) })),
      // per island: each ship drawn (a PR holding a berth) and whether its hull is on screen at this camera
      ships: Object.fromEntries((d.projects ?? []).map(p => [p.name, (p.berths ?? []).map(b => ({ pr: b.pr, berth: b.berth, tx: b.tx, ty: b.ty, visible: !!b.visible }))])),
      villagers: (d.agents ?? []).map(a => ({ id: a.id, handle: a.name, island: a.project, status: status(a.id), bucket: a.bucket,
        needsYou: a.needsYou, rect: a.rect })),
      labels: d.labels ?? [], badges: d.badges ?? [], edges, loop: d.loop ?? null, warnings: [...warnings, ...worldWarnings],
      caches: (() => { const r = village?.debug?.().sprites; return r ? { way: r.way, spriteMB: Math.round((r.bytes ?? 0) / 104857.6) / 10,
        mapTilePages: r.mapTiles?.pages ?? 0, atlasPages: r.actorAtlas?.pages ?? 0 } : null; })(),
    });
  },
  worlds() { return JSON.stringify(listWorlds().map(w => ({ id: w.id, name: w.name ?? w.id }))); },
  select(id) { village?.setSelected(id, { pan: true }); post({ select: id }); return !!sessions.get(id); },
  zoomStep(dir) { village?.key(dir > 0 ? '+' : '-'); awake(); return JSON.stringify(village?.camera() ?? null); },
  fit() { village?.key('0'); awake(); return JSON.stringify(village?.camera() ?? null); },
  // scity's camera moves count as someone looking (awake), as the View menu's do
  zoom(z) { const c = village.camera(); village.setCamera({ ...c, z }); awake(); return JSON.stringify(village.camera()); },
  camera(x, y) { const c = village.camera(); village.setCamera({ ...c, x, y }); awake(); return JSON.stringify(village.camera()); },
};
post({ ready: true });
