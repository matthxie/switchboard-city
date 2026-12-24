// The host API (design §6.1): createVillage(host, options) mounts the village on a canvas and returns the Village object.
// It knows neither app: a host gives it callbacks (select, activate, ...), the DOM elements, a key-value store, a clock and
// SnapshotSource/SnapshotView updates (contract/). Everything Agentville-specific lives in adapters/agentville.
//
// Dev params come from options.dev.search (a host passes its URL query; default none): ?fixture=<name> (a frozen
// fixture fetched from options.dev.fixtureUrl(name)), ?citydemo=1, ?citytier=N, ?seed=N, ?t=<sec> (pinned sim clock),
// ?grid=<mode>, ?night=0|1, ?slice=0, ?debug (village.dev: deterministic stepping and perf hooks).
import { cityDemo, isDemoId } from './city-demo.js';
import { venueDebug } from './compat/dock-debug.js';
import { makeView, viewFromFixture, toSnapshotView, assertSnapshot, isView, venueParams, venueHref, PANEL_HIT_KINDS } from '../contract/index.js';
import { loadWorld, saveWorld, loadSalt, cityCapOf, createBuildCache, createRulesMemo, worldSteps, drainSync, drainSliced,
  venueSig, venueAssignments, resolveMod, modCtx, listMods, DEFAULT_MOD, toWorldInput, createInputReuse, createNav, createSim,
  toScreen } from '../engine/index.js';
import { drawGridDebug, createRenderer, runEvents, createEventFx, pick as pickHit, imageAlphaAt, worldToCss, labelCands,
  labelBlockers, layoutLabels, createLabelLayer, layoutBadges, drawBadges, nightFrame, ariaSummary, artState, nextFrame,
  bucketOrder, projectCounts, townWater, debugItems, debugHomes, debugOutdoors, debugHits, debugWalkers, debugClusters,
  prNumber, devParams, FPS } from '../render/index.js';
import { createCameraCtl } from './camera-ctl.js';
import { attachInput, bindZoomButtons, villageAtTile } from './input-ctl.js';
import { memoryStore } from './store.js';
import { createIdleWork } from './idle-work.js';

const BG = '#1b4a7a';   // behind the grid when the mod's terrain class 0 has no colour
const MODES = new Set(['town', 'ground', 'walk', 'cover', 'lot']);   // 'town' = the M2/M3 renderer; the rest are M1 debug grids
const STEP_S = 0.05;
const ONSCREEN_MARGIN = 4;   // tiles round the view the sim still counts as on screen (walk vs fade, design §4)
// No store passed: nothing persists, so the seed and the opaque-id salt are fixed and every load of the same snapshot
// draws the same town. A host store keeps the per-install seed (derived from the clock) and a random salt, stored once.
const MEMORY_SALT = '5eed0000000000000000000000000000';

/**
 * @typedef {object} VillageHost   callbacks into the app (all but select and activate are optional)
 * @property {(id: string|null, opts: { fromVillage?: boolean, pan?: boolean }) => void} select   a click picked an agent (null: empty ground)
 * @property {(id: string, at: { x: number, y: number }) => void} activate   a double-click on an agent (open it)
 * @property {(id: string, at: { x: number, y: number } | { el: Element }) => void} [menu]   the agent's context menu
 * @property {() => boolean} [narrow]       the app is in its narrow layout (not read by the engine; for the host's own select)
 * @property {() => boolean} [visible]      live check that the village is on screen (default true); with setActive(on)
 * @property {() => boolean} [canPan]       setSelected may pan to the agent now (default true)
 * @property {() => void} [showQuiet]       the quiet-projects note's Show button
 * @property {(href: string|null) => void} [openPanel]   the optional PR panel: a venue or token hit opens it (absent: such hits do nothing)
 * @property {(frame: OverlayFrame) => void} [render]   render hook: after every drawn frame, above the world, below labels
 *
 * @typedef {object} Overlay   a drawing hook (overlays/<id>/), registered through options.overlays or village.addOverlay
 * @property {string} id
 * @property {(frame: OverlayFrame) => void} draw   must not throw; a throw is logged and the frame goes on
 *
 * @typedef {object} OverlayFrame
 * @property {CanvasRenderingContext2D} ctx   transform set to CSS px (dpr applied)
 * @property {number} w @property {number} h  @property {number} dpr @property {number} zoom
 * @property {number} t                       sim clock, seconds
 * @property {import('../contract/types.js').Agent[]} agents   the shown agents
 * @property {(id: string) => ({ x: number, y: number } | null)} pointOf   an agent's head point in CSS px, null when not drawn
 * @property {string|null} selected
 *
 * @typedef {object} VillageOptions
 * @property {{ root?: HTMLElement, canvas?: HTMLCanvasElement, labels?: HTMLElement|null, quietNote?: HTMLElement|null, doc?: Document }} [elements]
 *   default: the elements with ids village, cv, labels and quiet-note in options.elements.doc (default: the global document)
 * @property {{ get(key: string, fallback: any): any, set(key: string, value: any): void }} [store]   persistence (default: in memory)
 * @property {string} [world]               world (mod) id; unknown ids fall back to the default world
 * @property {(kind: string) => string} [icon]   label icon svg markup
 * @property {{ now?: () => number, perf?: () => number }} [clock]   wall clock (ms) and frame clock (ms)
 * @property {{ search?: string, fixtureUrl?: (name: string) => string }} [dev]
 * @property {Overlay[]} [overlays]
 * @property {Overlay|false} [traffic]      the message-traffic overlay (overlays/message-traffic); default off
 * @property {string} [assetsBase]          URL of the sprite-sheet folder (default: this package's render/assets/ninja-adventure/)
 * @property {number} [fps]                 frame rate of the ambient animation (default 8, at most 60); 0: no ambient
 *   animation, frames only on a change (snapshot, camera, input, sprites loading). Camera tweens still run at full rate.
 * @property {number} [moverFps]            frame rate of a world's movers (a monorail's cars) on their own clock (default 0:
 *   off, they move with the ambient frames). Above fps, the frames between two ambient frames redraw only the rects the
 *   cars on screen leave and reach (the rest of the view stays as drawn); at fps 0 they stop with everything else. At most 60.
 * @property {'low' | { preset?: 'low', spriteMB?: number, groundMB?: number, tileMB?: number, atlasPages?: number,
 *   prefetch?: boolean, tileStore?: boolean }} [memory]   render cache budgets (render/memory.js); default: the full
 *   budgets. 'low': smaller caches, no idle prefetch, no Map tiles stored across sessions.
 * @property {'fine' | number[]} [zooms]   a zoom ladder: 'fine' is render's FINE_ZOOMS (1/64 to 6x, every classic level
 *   in it). With one, the zoom buttons and keys step through it, wheel, trackpad pinch and two fingers on a touchscreen zoom
 *   smoothly round the pointer and settle on the nearest level, and every zoom pans freely. Default: the classic levels
 *   (ZOOMS) and steps.
 * @property {(message: string) => void} [onWarning]   a world warning for the host to show (a town clamped to its island's
 *   plot), once each time it starts
 *
 * @typedef {object} Village   what createVillage returns
 * @property {(snapshot?: import('../contract/types.js').SnapshotSource | import('../contract/types.js').SnapshotView) => void} update
 *   a new snapshot (a source is validated and throws SnapshotError); no argument: rebuild from the last one.
 *   With a SnapshotSource, setSelected(id) rebuilds by itself when the agent's project was hidden as quiet. With a built
 *   SnapshotView it cannot: the host builds the view again with `selected: id` and calls update(view) before
 *   setSelected(id) (adapters/agentville/README.md).
 * @property {(id: string|null, opts?: { pan?: boolean }) => void} setSelected
 * @property {(on?: boolean) => void} setActive   start (true, default) or stop (false) the draw loop
 * @property {(fps: number) => void} setFps   change options.fps while the village runs
 * @property {(fps: number) => void} setMoverFps   change options.moverFps while the village runs
 * @property {() => void} release   drop the render caches and kept layers now (a host whose village is hidden a while)
 * @property {() => void} refit
 * @property {(k: '+'|'='|'-'|'0') => void} key
 * @property {(on: boolean) => void} showAllTags
 * @property {(on: boolean) => void} setBubbles
 * @property {() => { v: 2, x: number, y: number, z: number }} camera
 * @property {(c: { v?: number, x?: number, y?: number, z: number }) => void} setCamera
 * @property {() => void} saveLayout
 * @property {(mode: 'town'|'ground'|'walk'|'cover'|'lot') => void} setGridMode
 * @property {(overlay: Overlay) => () => void} addOverlay   returns the remove function
 * @property {() => void} destroy
 * @property {() => object} debug   layout and perf facts for tests (shape kept from Agentville's villageDebug())
 * @property {() => VillageScene} describe   what the last frame drew, for tools and agents that check a host without
 *   screen capture. Computed only when called.
 *
 * @typedef {{ x: number, y: number, w: number, h: number }} CssRect   canvas CSS px
 * @typedef {object} VillageScene
 * @property {1} v
 * @property {{ x: number, y: number, z: number }} camera   tiles and zoom
 * @property {{ w: number, h: number }} viewport
 * @property {number|null} snapshotAt   the snapshot's `now` (ms)
 * @property {string} layout             'shared' or 'apart'
 * @property {{ name: string, label: string|null, tiles: { x: number, y: number, w: number, h: number }, rect: CssRect,
 *   accent: string|null, prs: number, berths: { pr: string, venue: string, berth: string, tx: number, ty: number,
 *   face: number, visible: boolean }[], art?: { movers: object[], decor: object } }[]} projects   label: the sign's text when the snapshot
 *   gives one (contract 1.3 Project.label), else null (the sign shows the name). prs: that project's PRs drawn as ships
 *   (they hold a venue berth this poll; a merged PR sailing away is not counted), 0 when none. berths: the berth each of
 *   them holds (visible: its middle is inside the viewport at this camera). art: the world art kit's movers (paths in tiles) and decor counts, when its world has an art kit
 * @property {{ id: string, name: string, project: string, bucket: string, needsYou: boolean, rect: CssRect|null }[]} agents
 *   rect: the drawn sprite, null when the agent is indoors or off screen
 * @property {{ text: string, cls: string, x: number, y: number }[]} labels
 * @property {{ id: string, kind: string, rect: CssRect }[]} badges
 * @property {string|null} selected
 * @property {{ active: boolean, fps: number, moverFps: number, engine: string, art: string, frames: number, moverFrames: number, released: number }} loop
 *   released: how many times release() dropped the caches; moverFrames: frames that moved only the cars (options.moverFps)
 * @property {{ perf: object, step: (seconds: number) => object }} [dev]   only with ?debug in options.dev.search
 */

/**
 * @param {VillageHost} host
 * @param {VillageOptions} [options]
 */
export function createVillage(host, options = {}) {
  if (!host || typeof host.select !== 'function' || typeof host.activate !== 'function')
    throw new TypeError('createVillage(host): host.select(id, opts) and host.activate(id, at) are required functions');
  const app = { select: (id, o) => host.select(id, o), activate: (id, at) => host.activate(id, at), menu: (id, at) => host.menu?.(id, at) };
  const el = options.elements || {}, doc = el.doc || el.canvas?.ownerDocument || globalThis.document;
  const win = doc?.defaultView || globalThis;
  const root = el.root || doc.getElementById('village');
  const cv = el.canvas || doc.getElementById('cv');
  const labels = el.labels !== undefined ? el.labels : doc.getElementById('labels');
  const quietNote = el.quietNote !== undefined ? el.quietNote : doc.getElementById('quiet-note');
  if (!root || !cv) throw new Error('createVillage: no root element or canvas (pass options.elements.root and .canvas, or add #village and #cv)');
  const ownStore = !!options.store, store = options.store || memoryStore();
  const icon = options.icon || (() => '');
  const wallNow = options.clock?.now || (() => Date.now());
  const perfNow = options.clock?.perf || (() => win.performance.now());
  const search = options.dev?.search || '';
  const fixtureUrl = options.dev?.fixtureUrl || (name => `/__fixtures/engine/${name}.json`);
  const hooks = [...(options.overlays || []), ...(options.traffic ? [options.traffic] : [])];
  // the sprite sheets (render/assets/ninja-adventure, CC0); a bundling host serves them itself and passes the URL
  const assetsBase = options.assetsBase || new URL('../render/assets/ninja-adventure/', import.meta.url).href;
  const ctx = cv.getContext('2d');
  const params = new URLSearchParams(search);
  const dev = devParams(search);
  const DEMO = dev.demo;
  const fixtureName = /^[a-z0-9-]+$/.test(params.get('fixture') || '') ? params.get('fixture') : null;
  const forcedTier = dev.tier;   // the mod's tier hook clamps to its own tier count
  const forcedStyle = dev.style, seedParam = dev.seed, simT = dev.t;
  let mode = MODES.has(params.get('grid')) ? params.get('grid') : 'town';
  const nightParam = params.get('night');   // '1' | '0' | null (null: local time)

  cv.dataset.art = 'loading';   // ready | failed once the art is in (classic contract); data-engine keeps the engine state
  cv.dataset.engine = 'loading';
  if (labels) labels.replaceChildren();
  const labelLayer = labels ? createLabelLayer(labels, { icon }) : null;
  const measureCtx = doc.createElement('canvas').getContext('2d'), textW = new Map();
  const measure = (text, font) => { const k = font + text; if (!textW.has(k)) { measureCtx.font = font; textW.set(k, measureCtx.measureText(text).width); } return textW.get(k); };

  // options.world picks a registered world; an unknown id falls back to the default world (village-mods.md §5.2).
  const picked = listMods().some(m => m.id === options.world) ? options.world : DEFAULT_MOD;
  let mod;
  try { mod = resolveMod(picked); }   // a world that fails to load (bad apiVersion, missing parent) falls back to the default
  catch (e) { console.warn(`world ${picked} failed to load, using ${DEFAULT_MOD}: ${e.message}`); mod = resolveMod(DEFAULT_MOD); }
  const CAM_KEY = mod.id === DEFAULT_MOD ? 'va.cam.e2' : `va.cam.e2.${mod.id}`;   // each world keeps its own camera
  const BG_COL = mod.terrain?.classes?.find(c => c.code === 0)?.color || BG;   // outside the grid is terrain class 0
  const persisted = loadWorld(store, { demo: DEMO || !!fixtureName, now: ownStore ? wallNow() : undefined, mod, adopt: !fixtureName });   // a classic import is kept at once
  const salt = ownStore ? loadSalt(store) : MEMORY_SALT;   // secret, never in WorldInput (review M1): opaque ids are not a public hash of the seed
  const buildCache = createBuildCache();     // incremental rebuilds: only changed projects re-plan and re-stamp
  let fixture = null, fixtureState = fixtureName ? 'loading' : 'none', demo = null;
  if (fixtureName) {
    win.fetch(fixtureUrl(fixtureName))
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(fx => { fixture = fx; fixtureState = 'ready'; rebuild(); })
      .catch(e => { fixtureState = 'failed'; if (destroyed) return; console.warn(`engine: fixture ${fixtureName} unavailable: ${e.message}`); cv.dataset.engine = 'failed'; });
  }

  const vp = () => ({ w: root.clientWidth, h: root.clientHeight });
  // Reduced motion: the snapshot's setting or the OS setting, the OS one read live on each use (frame, camera move), as
  // Agentville's engine read S.reduceMotion (its app setting || the prefers-reduced-motion query). The snapshot's value
  // reaches the world input at the next rebuild.
  const reduceQuery = win.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  const reduceMotion = () => !!view?.reduceMotion || !!reduceQuery?.matches;
  // parity: camera.persisted
  const camera = createCameraCtl({ vp, store, key: CAM_KEY, reduceMotion, now: perfNow, zooms: options.zooms, timers: win, onSettle: () => invalidate() });
  const saved = store.get(CAM_KEY, null);
  if (saved && saved.v === 2) camera.set(saved);
  let firstFit = !saved;
  // perf (debug): buildMs = buildWorld, rebuildMs = a whole rebuild that built a world (rules, plan, build, nav, sim),
  // pollMs = the last rebuild that kept the world (status changes only), drawMs = the last frame
  let world = null, sig = '', view = null, selected = null, lastError = null, perf = { buildMs: 0, rebuildMs: 0, pollMs: 0, drawMs: 0, moverMs: 0 };
  // options.onWarning(message): a world's warnings for the host (a town clamped to its plot), each once while it lasts
  let warned = new Set();
  const warnOnce = lint => {
    const now = new Set((lint || []).filter(l => l.code === 'plot-clamp').map(l => l.message));
    for (const m of now) if (!warned.has(m)) { try { options.onWarning?.(m); } catch { /* a host's hook does not stop the build */ } }
    warned = now;
  };
  // frame times of the last FRAME_RING draws, and the longest main-thread task (longtask entries, ?debug only)
  // simMs: the sim tick inside each of those frames (its fixed 50 ms steps), so the render share is frame - sim
  const FRAME_RING = 600, frameMs = new Float32Array(FRAME_RING), simMs = new Float32Array(FRAME_RING);
  let frameN = 0, longestTaskMs = null, lastSimMs = 0;
  let trace = null;   // ?debug only (villagePerf.trace): one row per drawn frame, for the perf harness's --trace
  if (params.has('debug') && typeof PerformanceObserver === 'function') {
    try {
      new PerformanceObserver(l => { for (const e of l.getEntries()) longestTaskMs = Math.max(longestTaskMs ?? 0, e.duration); })
        .observe({ type: 'longtask', buffered: true });
      longestTaskMs = 0;
    } catch { /* no longtask entries in this browser */ }
  }
  // an island's tile rect for a fly-to: its own area (the separate layout), else its block
  const islandRect = v => { const a = v.area ?? v.block; return { ox: a.x, oy: a.y, w: a.w, h: a.h }; };
  function frameStats(ring = frameMs) {
    const n = Math.min(frameN, FRAME_RING);
    if (!n) return { n: 0, p50: 0, p95: 0, max: 0 };
    const a = Array.from(ring.subarray(0, n)).sort((x, y) => x - y), q = p => +a[Math.min(n - 1, Math.floor(p * n))].toFixed(2);
    return { n, p50: q(0.5), p95: q(0.95), max: +a[n - 1].toFixed(2) };
  }
  /** The sim's own cost over the frame ring (debug perf block): summed sim and frame ms since reset(), the sim's share of
   *  the frame time, and the sim's ambient LOD state. Frame times INCLUDE the sim (draw() times it inside the frame). */
  function simStats() {
    const n = Math.min(frameN, FRAME_RING);
    let simSum = 0, frameSum = 0;
    for (let i = 0; i < n; i++) { simSum += simMs[i]; frameSum += frameMs[i]; }
    return { n, simSumMs: +simSum.toFixed(2), frameSumMs: +frameSum.toFixed(2), meanMs: n ? +(simSum / n).toFixed(3) : 0,
      share: frameSum > 0 ? +(simSum / frameSum).toFixed(3) : 0, lod: sim?.lod ?? null };
  }
  // M6 world events: sim events -> mod.events -> active effects (render/event-fx.js). newObjects: ids new in the last world build.
  const evfx = createEventFx();
  let prevObjIds = null, newObjects = [], evStats = { status: 'none', ms: 0, specs: 0 };
  let berths = null;                         // venueAssignments(): PR -> venue berth, per poll (no rebuild)
  let raf = 0, renderer = null, nav = null, sim = null, hits = [], lastT = 0, simPinned = false;
  // Rebuild-cost memos (M3, per project since M7): the rules phase per project whose rule inputs are unchanged
  // (world/rules-memo.js; unchanged input records come back as the same objects, mod/input.js createInputReuse), and the
  // nav for unchanged nav content.
  const rulesMemo = createRulesMemo(), inputReuse = createInputReuse();
  let navMemo = '';                          // the nav's world key, or a function giving it (world/world-steps.js)
  const reuse = { rules: 0, nav: 0, builds: 0 };
  // id maps of the latest WorldInput (sim actors carry opaque ids; the app selects by server id)
  let toServerId = id => id, toOpaqueId = id => id;
  let stepped = false;                       // window.villageStep took over the clock: frames stop ticking in real time
  const alphaAt = imageAlphaAt();
  // load timeline for captures and debugging (ms since createEngine): world built, first frame drawn, sprites settled
  const T0 = perfNow(), timing = { builtMs: null, readyMs: null, settledMs: null, pinMs: 0, frames: 0 };

  // parity: loop.visibility-rules (the host's part: host.visible(); setActive(false) stops the loop)
  let wanted = true, latest = null;   // latest: the last snapshot the host gave update()
  let destroyed = false;              // destroy(): no rebuild, frame or DOM write after it (the canvas may be reused)
  const active = () => wanted && !doc.hidden && (host.visible ? !!host.visible() : true) && root.clientWidth > 0;

  function currentView() {
    const now = fixture?.now ?? wallNow();
    if (fixture) return venueParams(viewFromFixture(fixture, { now }), search);
    if (DEMO) { demo ||= cityDemo(now); return makeView({ agents: demo.agents, projects: demo.projects }, { now, demo: true }); }
    if (!latest) return makeView({ agents: [] }, { now });
    return isView(latest) ? toSnapshotView(latest) : toSnapshotView(latest, { selected, now });
  }
  // parity: world.quiet-note-show
  function updateQuietNote() {
    if (!quietNote) return;
    const quiet = view?.quiet || [], n = quiet.length;
    quietNote.hidden = !n;
    if (!n || quietNote.dataset.n === String(n)) return;
    quietNote.dataset.n = String(n);
    quietNote.innerHTML = `<span>${n} quiet project${n === 1 ? '' : 's'} hidden</span><button type="button" class="ghost">Show</button>`;
  }
  const onQuietClick = e => { if (e.target.closest('button')) host.showQuiet?.(); };
  quietNote?.addEventListener('click', onQuietClick);

  // The cold build (no world yet) runs in slices (core/slices.js): the rules, the world build, the nav, the sim and the
  // first snapshot each end a task, so no frame or input waits behind all of them at once. A rebuild asked for while it
  // runs is done after it. Every later rebuild runs at once (polls and growth must be visible on return). ?slice=0: never.
  const SLICE_COLD = params.get('slice') !== '0';
  let building = null;
  function rebuild() {
    if (destroyed || fixtureState === 'loading') return;
    if (building) { building.again = true; return; }
    if (world || !SLICE_COLD) { drainSync(rebuildSteps()); return; }
    const b = building = { again: false };
    // 16 ms slices: a slice ends after the step that crosses the budget, so the longest task is about the budget plus the
    // longest step (~25 ms, the road graph, on the 1,000-agent town), inside the 50 ms long-task budget
    drainSliced(untilDestroyed(rebuildSteps()), { budgetMs: 16 })
      .catch(e => { if (destroyed) return; lastError = e.message; console.warn(`engine: world build failed: ${e.message}`); cv.dataset.engine = 'failed'; })
      .finally(() => { building = null; if (b.again) rebuild(); });
  }
  /** A sliced build stops at its next slice once the village is destroyed. */
  function* untilDestroyed(steps) {
    for (let r = steps.next(); !r.done; r = destroyed ? { done: true } : steps.next()) yield r.value;
  }
  function* rebuildSteps() {
    const r0 = perfNow();
    view = currentView();
    updateQuietNote();
    if (!view.agents.length) { world = null; sig = ''; cv.dataset.engine = 'empty'; invalidate(); return; }
    try {
      const seed = seedParam ?? persisted.seed ?? 0;
      const { input, serverId, opaqueId } = toWorldInput(view, { seed, salt, env: { reduceMotion: view.reduceMotion, zoom: camera.cam.z }, features: mod.features, reuse: inputReuse });
      renderer?.noteSeen?.(input.agents.map(a => a.id));   // first-seen order (stable looks), in snapshot order
      // ctx.time.now is the only clock a rule hook sees; the rules memo records per project whether a hook read it
      const ctxFor = projectKey => modCtx(mod, { seed, now: view.now, projectKey, forcedTier, forcedStyle });
      // every mod hook runs once here (plain data); the sig check and the build both consume the same rules.
      // Per project, skipped when nothing its hooks read changed (world/rules-memo.js: its project record, agents and PRs,
      // persisted block + held lots, mod, seed, forced tier/style; plus `now` when a hook read the clock last time), so a
      // status flip re-runs only the projects whose agents flipped.
      // city cap (Settings -> Advanced, world/prune.js): homes per city; past it long-idle homes retire. Read every poll.
      const cityCap = cityCapOf(store);
      const opts = { now: view.now, seed, forcedTier, forcedStyle, serverId, ctxFor, cityCap };
      const { rules, pv, ran } = rulesMemo.run({ input, persisted, mod, opts, cache: buildCache });
      if (!ran.length) reuse.rules++;
      if (!world) yield 'rules';
      // a venue level change rebuilds too (its plan changes); berths are reassigned every poll without a rebuild
      toServerId = serverId; toOpaqueId = opaqueId;
      const vsig = venueSig(input, mod, persisted, ctxFor(''));
      // the separate layout (snapshot `layout: 'apart'`) builds another world from the same rules: a switch rebuilds
      const lsig = input.layout ? `|layout:${input.layout}` : '';
      const fullSig = (vsig ? `${pv.sig}|${vsig}` : pv.sig) + lsig;
      if (fullSig === sig && world) {
        berths = venueAssignments(world, input, mod, persisted, ctxFor('')); sim?.applySnapshot(input, { berths: berths.prs }); syncSelection();
        perf.pollMs = +(perfNow() - r0).toFixed(2);
        return;
      }
      // build, nav, sim and the first snapshot (world/world-steps.js). `world` is set only once all of them are done, so a
      // frame drawn between slices of the cold build never sees a world without its sim.
      const out = yield* worldSteps({
        input, persisted, mod, build: { now: view.now, seed, forcedTier, forcedStyle, serverId, rules, cache: buildCache, cityCap },
        nav, navMemo, sim, berthCtx: ctxFor(''),
        createNav, createSim: (w, n) => createSim({ world: w, nav: n, seed, mod, serverId, clock: simT != null ? () => (simT / 480) % 1 : undefined }),
        onWorld: (w, ms) => {
          perf.buildMs = Math.round(ms);
          { const v2 = venueSig(input, mod, persisted, ctxFor('')); sig = (v2 ? `${pv.sig}|${v2}` : pv.sig) + lsig; }   // after the build: persisted.venues now holds every venue
          lastError = null;
          // M2/M3: renderer, nav and sim follow the world; the sim keeps its actors across rebuilds
          renderer ||= createRenderer({ canvas: cv, mod, debug: params.has('debug'), art: { search, base: assetsBase, store }, memory: options.memory });
          renderer.setWorld(w);
          { const ids = new Set(w.objects.keys()); newObjects = prevObjIds ? [...ids].filter(id => !prevObjIds.has(id)).map(id => { const o = w.objects.get(id); return { id, project: o.project ?? null, kind: o.kind, model: o.model }; }) : []; prevObjIds = ids; }
          syncArt();
          reuse.builds++;
        },
      });
      ({ world, nav, sim, berths } = out); navMemo = out.navMemo;
      if (out.navReused) reuse.nav++;
      for (const r of world.retired || []) sim?.events?.emit?.('retire', { project: r.project, lot: r.lot });   // city cap cue
      warnOnce(world.lint);
      pumpEvents();   // P4: the sim read opts.berths in worldSteps' first snapshot
      if (simT != null && !simPinned) {   // ?t pins the clock
        simPinned = true;
        const p0 = perfNow();
        if (sim.step) sim.step(simT); else for (let i = 0, n = Math.round(simT / STEP_S); i < n; i++) sim.tick(STEP_S);
        timing.pinMs = Math.round(perfNow() - p0);
      }
      syncSelection();
      timing.builtMs ??= Math.round(perfNow() - T0);
      // Built but not on screen (the panel is full width and the village is not peeked or zen): nothing draws, so say
      // so rather than look stuck in 'loading'. The first frame drawn sets 'ready'.
      if (cv.dataset.engine !== 'ready' && !active()) cv.dataset.engine = 'hidden';
      if (!fixtureName) saveWorld(store, persisted, { demo: DEMO, mod });
      // parity: camera.home-fit
      // parity: camera.auto-refit
      // What a fit shows: the layout's camera focus (api.js LayoutResult.focus; the engine defaults it to the bounds).
      camera.setRects(world.focus ?? world.bounds, world.bounds);
      cv.dataset.villages = String(world.villages.length);
      if (firstFit || (!camera.userMoved && !selected)) { if (camera.home({ animate: false })) firstFit = false; }
      perf.rebuildMs = Math.round(perfNow() - r0);
    } catch (e) {
      lastError = e.message;
      console.warn(`engine: world build failed: ${e.message}`);
      cv.dataset.engine = 'failed';
    }
    invalidate();
  }

  // ---------- drawing ----------
  // parity: loop.fps-8-on-demand
  // Frames run at 8 fps while visible and animating (a live sim), every animation frame during a camera tween or while
  // sprites stream in, and on demand otherwise (a pinned ?t, a stepped capture, reduced motion with nothing moving).
  let timer = 0;
  const fpsOf = n => (typeof n === 'number' && Number.isFinite(n) ? Math.min(60, Math.max(0, n)) : FPS);
  let fps = fpsOf(options.fps);
  // Movers on their own clock (options.moverFps): between two ambient frames, frames that move only the cars on screen
  // (moverFrame). fullAt: when the next ambient frame is due while such frames run (0: none run).
  const moverFpsOf = n => (typeof n === 'number' && Number.isFinite(n) ? Math.min(60, Math.max(0, n)) : 0);
  let moverFps = moverFpsOf(options.moverFps), fullAt = 0, moverFrames = 0, moverDue = 0;
  // the mover clock (s): real time while frames run (a step of at most 0.25 s, so a pause does not jump the cars), smooth
  // between the sim's 50 ms steps. moverPerf: when it last moved (0: paused).
  let moverT = 0, moverPerf = 0, lastArgs = null, lastBadges = [];   // lastArgs, lastBadges: the last full frame's, for moverFrame
  function moverTick() {
    const now = perfNow();
    if (moverPerf) moverT += Math.min(0.25, Math.max(0, now - moverPerf) / 1000);
    else if (!moverT) moverT = sim?.now ?? 0;
    moverPerf = now;
    return moverT;
  }
  const moverStep = () => (moverFps > fps && fps > 0 && renderer?.moversInView?.() > 0 ? 1000 / moverFps : 0);
  function invalidate() { fullAt = 0; if (!destroyed && !raf && active()) { clearTimeout(timer); timer = 0; raf = win.requestAnimationFrame(frame); } }
  function wait(ms) { clearTimeout(timer); timer = setTimeout(() => { timer = 0; if (!raf) raf = win.requestAnimationFrame(frame); }, ms); }
  // The next mover frame is due a step after the last one was due (not after it ran), so the rate holds; the timer fires
  // half a display frame early, as requestAnimationFrame then waits up to one.
  function moverWait(ms, left) {
    const now = perfNow();
    moverDue = moverDue && now - moverDue < ms ? moverDue + ms : now + ms;
    wait(Math.max(0, Math.min(left, moverDue - now) - 8));
  }
  function schedule() {
    const animating = !!world && mode === 'town' && simT == null && !stepped && !reduceMotion();
    const next = nextFrame({ active: active(), tweening: camera.tweening, streaming: !!world && streaming(), animating, fps });
    clearTimeout(timer); timer = 0; fullAt = 0;
    if (next === 'raf') raf = win.requestAnimationFrame(frame);
    else if (next != null) {
      const ms = animating ? moverStep() : 0;
      if (ms && ms < next - 1) { fullAt = perfNow() + next; moverDue = 0; moverWait(ms, next); } else wait(next);
    }
    if (next == null) moverPerf = 0;   // the loop stops: the mover clock waits with it
  }
  function frame() {
    raf = 0;
    if (fullAt) {
      const left = fullAt - perfNow(), ms = moverStep();
      // a mover frame drew (or nothing moved): the next one. It could not (the view changed, the kept layer is stale) or
      // failed part way: a full frame now, which keeps the layer again (a view that keeps none runs no mover frames:
      // renderer moversInView is 0 then)
      if (left > 4 && ms && active() && moverFrame()) { moverWait(ms, left); return; }
      fullAt = 0;
    }
    draw(); schedule(); idleWork.rasterSoon(); idleWork.prefetchSoon();
  }
  /**
   * A frame that moves only the cars: the renderer gives the device px rects they leave and reach, and the last full
   * frame is drawn again inside them (same sim time, camera and night; the cars at the mover clock), then the canvas
   * badges and overlays there. False: a full frame must follow (the view changed, nothing was kept to draw over, or it
   * failed part way).
   */
  function moverFrame() {
    const f = lastArgs, { w, h } = vp(), dpr = win.devicePixelRatio || 1;
    if (!f || !world || mode !== 'town' || !renderer?.moverDirty || lastError || camera.tweening || camera.gesturing) return false;
    const cam = camera.cam;
    if (cam.x !== f.cam.x || cam.y !== f.cam.y || cam.z !== f.cam.z || w !== f.view.cssW || h !== f.view.cssH || dpr !== f.view.dpr) return false;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) return false;
    const pf = { ...f, moverT: moverTick(), partial: true };
    let rects = null;
    try { rects = renderer.moverDirty(pf); } catch { rects = null; }
    if (rects == null) return false;
    if (!rects.length) return true;
    const t0 = perfNow();
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    for (const r of rects) ctx.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    ctx.clip();
    let ok = false;
    try {
      ok = renderer.draw(pf) != null;   // null: it drew nothing (the kept layer is gone)
      if (ok) {
        runOverlays({ w, h, dpr, cam });
        if (lastBadges.length) { ctx.setTransform(1, 0, 0, 1, 0, 0); drawBadges(ctx, lastBadges, { dpr, zoom: cam.z }); }
      }
    } catch (e) { console.warn(`engine: mover frame failed: ${e.message}`); ok = false; }
    ctx.restore();
    if (ok) { moverFrames++; perf.moverMs = +(perfNow() - t0).toFixed(2); }
    return ok;
  }
  // Sprites still queued after a frame and the idle prefetch run between frames (idle-work.js).
  const idleWork = createIdleWork({ renderer: () => renderer, canRun: () => active() && mode === 'town', invalidate });
  /** Drains the sim's events into the mod's events hook (10 ms deadline, throw-safe) and stamps the specs at the sim clock. */
  function pumpEvents() {
    if (!sim?.events?.drain) return;
    const diff = sim.events.drain();
    if (!diff.length || typeof mod.events !== 'function') return;
    const t = sim.now ?? 0, accents = renderer?.accents?.();
    const ctx = { ...modCtx(mod, { seed: seedParam ?? persisted.seed ?? 0, now: view?.now ?? 0 }), newObjects,
      accentOf: p => accents?.get(p) ?? world?.villages?.find(v => v.name === p)?.accent ?? null,
      actorsOf: p => [...sim.actors.values()].filter(a => a.kind === 'agent' && a.project === p).map(a => String(a.id)) };
    const r = runEvents(mod.events, diff.map(e => Object.freeze({ ...e })), ctx);
    evfx.add(r.specs, t);
    evStats = { status: r.status, ms: +r.ms.toFixed(2), specs: r.specs.length };
  }
  /** The app's selection (server id) on the sim (opaque actor ids). */
  function syncSelection() { sim?.select?.(selected != null ? toOpaqueId(selected) : null); }
  /** Sim on-screen test in tile coords: the view rect plus a margin (off-screen trips fade, on-screen ones walk). */
  function onScreenFn(w, h, margin = ONSCREEN_MARGIN) {
    const cam = camera.cam;
    const c = toScreen(cam.x, cam.y), hw = w / 2 / cam.z, hh = h / 2 / cam.z, mx = margin * 32, my = margin * 16;
    const x0 = c.sx - hw - mx, x1 = c.sx + hw + mx, y0 = c.sy - hh - my, y1 = c.sy + hh + my;
    return (x, y) => { const sx = (x - y) * 16, sy = (x + y) * 8; return sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1; };
  }
  const actorList = () => (sim ? [...sim.actors.values()] : []);
  /** Actors outdoors inside the view rect (no margin), for the debug perf block. */
  function onScreenCount(actors, w, h) {
    if (!w || !h) return 0;
    const inView = onScreenFn(w, h, 0);
    let n = 0;
    for (const a of actors) if (!(a.flags & 8) && Number.isFinite(a.x) && inView(a.x, a.y)) n++;
    return n;
  }
  const agentOf = id => view?.byId?.get(id) ?? view?.agents?.find(a => a.id === id) ?? null;
  // overlay state: input hover/cursor, Alt, bubbles; and the last frame's badges / placed labels (debug)
  let hover = null, hoverVil = null, hoverPanel = null, cursor = null, alt = false, bubbles = true;
  let badges = [], placed = [];

  function draw(arg) {
    const tickReal = !(arg && arg.tick === false) && !stepped;
    const { w, h } = vp(), dpr = win.devicePixelRatio || 1;
    if (!w || !h) return;
    if (camera.tick(perfNow())) { /* tween in flight: schedule() keeps rAF going */ }
    const cam = camera.cam;
    // a zoom gesture's frames scale the last frame drawn: keep it before the canvas is cleared (renderer holdFrame)
    const gesture = camera.gesturing && !!world && mode === 'town' && !!renderer?.holdFrame?.();
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cv.style.width = `${w}px`; cv.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = BG_COL;
    ctx.fillRect(0, 0, w, h);
    const t0 = perfNow();
    badges = [];
    lastArgs = null;
    if (world && mode === 'town' && renderer) {
      const now = perfNow(), dt = lastT ? Math.min(0.25, (now - lastT) / 1000) : 0;
      lastT = now;
      try {
        sim?.setOnScreen?.(onScreenFn(w, h));
        sim?.setView?.({ zoom: cam.z });           // ambient LOD (sim/world-sim.js): zoomed out or off screen ticks less
        const s0 = perfNow();
        if (sim && simT == null && tickReal) sim.tick(dt);
        lastSimMs = perfNow() - s0;
        pumpEvents();
        evfx.prune(sim?.now ?? 0);
        // parity: night.amount-by-local-time
        const nf = nightFrame(nightParam);
        const actors = actorList();
        // the cars ride the mover clock while the town animates in real time; a pinned or stepped clock moves them by sim time
        const mt = simT == null && !stepped && !reduceMotion() ? (tickReal ? moverTick() : moverT) : undefined;
        const args = { cam: { ...cam }, view: { cssW: w, cssH: h, dpr }, actors, t: sim?.now ?? 0, fx: evfx.active(sim?.now ?? 0), berths: berths?.prs, night: nf.night, phase: nf.phase ?? undefined,
          mode: cam.z <= 0.25 ? 'map' : 'town', alpha: sim?.alpha ?? 1, selected: sim?.selected ?? null, hoverPanel,
          still: reduceMotion() || simT != null, gesture, ...(mt !== undefined ? { moverT: mt } : {}) };
        hits = renderer.draw(args);
        lastArgs = gesture ? null : args;
        if (!gesture) runOverlays({ w, h, dpr, cam });   // a gesture frame's held picture already has them
        overlays(actors, { w, h, dpr, cam });
      } catch (e) { lastError = e.message; console.warn(`engine: frame failed: ${e.message}`); }
    } else if (world) {
      try { drawGridDebug(ctx, world, { cam, cssW: w, cssH: h, mode }); } catch (e) { lastError = e.message; }
      labelLayer?.render([]);
    } else labelLayer?.render([]);
    perf.drawMs = +(perfNow() - t0).toFixed(2);
    if (trace && trace.length < 4000) { const st = renderer?.stats?.(); trace.push([+t0.toFixed(1), perf.drawMs, cam.z, st?.rasterN ?? 0, st?.rasterMs ?? 0, st?.queued ?? 0, st?.pending ?? 0, st?.phase ?? null, st?.way ?? null]); }
    if (world) { frameMs[frameN % FRAME_RING] = perf.drawMs; simMs[frameN % FRAME_RING] = lastSimMs; frameN++; }
    lastSimMs = 0;
    if (lastError) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = '11px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillText(`New village engine (beta) · ${lastError}`, 8, h - 8);
    }
    timing.frames++;
    syncArt();
    cv.dataset.zoom = String(cam.z);
    updateAria();
    if (world && !lastError) {
      if (cv.dataset.engine !== 'ready') timing.readyMs ??= Math.round(perfNow() - T0);
      cv.dataset.engine = 'ready';
      if (timing.readyMs != null && timing.settledMs == null && mode === 'town' && !streaming()) timing.settledMs = Math.round(perfNow() - T0);
    }
  }
  // parity: aria.dataset-art-villages-zoom
  // data-art follows the art loading, drawn or not (classic sets it when the sheets load, even under a full panel)
  let artTimer = 0;
  function syncArt() {
    const art = renderer ? artState(renderer.stats?.()) : 'loading';
    if (art !== 'loading') { if (cv.dataset.art !== art) cv.dataset.art = art; return true; }
    if (!artTimer && renderer && !destroyed) artTimer = setTimeout(() => { artTimer = 0; syncArt(); }, 200);
    return false;
  }
  function streaming() {
    const s = renderer?.stats?.();
    return !!s && (!s.artReady || s.pending > 0 || s.queued > 0 || s.groundPending > 0);   // groundPending: chunks still flat (bake budget)
  }

  // ---------- overlays: badges (canvas, device px) and DOM labels ----------
  // where the canvas draws a world point (the snapped camera of the frame, render/camera.js worldToDevice), in CSS px
  const toCss = (cam, w, h, dpr = win.devicePixelRatio || 1) => (tx, ty) => worldToCss(cam, { w, h, dpr }, tx, ty);
  function overlays(actors, { w, h, dpr, cam }) {
    const css = toCss(cam, w, h, dpr), z = cam.z;
    // badges and labels only ever look up the agents the frame drew (hits), so only those are resolved (PERF M7: not every
    // agent actor on every frame, which at map zoom was most of this function)
    const byOpaque = new Map(), agentHits = new Map();
    for (const hh of hits) {
      if (hh.kind !== 'agent' || agentHits.has(hh.id)) continue;
      agentHits.set(hh.id, hh);
      if (sim?.actors.get(hh.id)?.kind !== 'agent') continue;
      const ag = agentOf(toServerId(hh.id));
      if (ag) byOpaque.set(hh.id, ag);
    }
    // parity: vil.status-badges
    // parity: vil.badges-hidden-bubbles-off
    const keep = new Set([hover, selected, cursor].filter(Boolean).map(id => toOpaqueId(id)));
    const bs = z >= 1 ? layoutBadges(hits, byOpaque, { zoom: z, bubbles, keep, frame: Math.floor((sim?.now ?? 0) * 2) }) : [];
    lastBadges = bs;
    if (bs.length) { ctx.setTransform(1, 0, 0, 1, 0, 0); drawBadges(ctx, bs, { dpr, zoom: z }); }
    badges = bs.map(b => ({ ...b, id: toServerId(b.id) ?? b.id }));
    const badgeOf = new Map(badges.map(b => [b.id, b]));
    // labels: the tag sits on the badge top when there is one, else the drawn sprite's head
    const agents = [];
    for (const [oid, hh] of agentHits) {
      const sid = toServerId(oid) ?? oid, ag = byOpaque.get(oid);
      if (!ag) continue;
      const b = badgeOf.get(sid), [x0, y0, x1] = hh.rect;
      agents.push({ id: sid, name: ag.name, bucket: ag.bucket, severity: ag.severity, prompt: ag.prompt, since: ag.since,
        rect: { x: x0, y: b ? b.t : y0, w: x1 - x0 }, ...(b ? { badge: { l: b.l, t: b.t, r: b.r, b: b.b } } : {}) });
    }
    const counts = z < 1 ? projectCounts(view?.agents) : null;
    const villages = world.villages.map(v => {
      const pz = v.plaza || { x: v.block.x, y: v.block.y, w: v.block.w };
      const p = css(pz.x + pz.w / 2, pz.y + 1);
      const label = labelsOf().get(v.name);
      return { name: v.name, ...(label ? { label } : {}), accent: renderer?.accents?.().get(v.name) ?? v.accent, x: p.x, y: p.y, ...(counts ? { counts: counts.get(v.name) } : {}) };
    });
    const prs = [];
    // tags on the hulls at zoom 3 (the PR number of the item a token carries), at the top of its sprite: a hull drawn in
    // strips (renderer sliceHull) has a hit per strip, so its tag sits over the union of them, one tag per hull
    if (z >= 3) {
      const hulls = new Map();
      for (const hh of hits) {
        if (!PANEL_HIT_KINDS.has(hh.kind)) continue;
        const r = hulls.get(hh.id);
        if (r) { r[0] = Math.min(r[0], hh.rect[0]); r[1] = Math.min(r[1], hh.rect[1]); r[2] = Math.max(r[2], hh.rect[2]); }
        else hulls.set(hh.id, [hh.rect[0], hh.rect[1], hh.rect[2]]);
      }
      for (const [id, r] of hulls) {
        const a = sim?.actors.get(id), n = a?.kind === 'token' ? prNumber(a.item) : null;
        if (n == null) continue;
        const x = (r[0] + r[2]) / 2, y = r[1];
        if (x < -60 || y < -60 || x > w + 60 || y > h + 60) continue;
        prs.push({ id, pr: n, x, y });
      }
    }
    if (z >= 3) for (const o of world.objects.values()) {
      if (o.kind !== 'building' || o.data?.owner !== 'pr') continue;
      const n = prNumber(o.data.pr);
      if (n == null) continue;
      const p = css((o.door?.tx ?? o.tx + o.w / 2) + 0.5, o.ty + o.h + 0.875);
      if (p.x < -60 || p.y < -60 || p.x > w + 60 || p.y > h + 60) continue;
      prs.push({ id: o.id, pr: n, x: p.x, y: p.y });
    }
    // the selected agent indoors : its tag by the home's door
    let indoorsSel = null;
    const selA = sim?.selected != null ? sim.actors.get(sim.selected) : null;
    const selHome = selA ? selA.home ?? selA._target?.homeId : null;
    if (selA && (selA.flags & 8) && selHome != null && z >= 1) {
      const ho = world.objects.get(selHome), ag = agentOf(selected);
      if (ho && ag) { const p = css((ho.door?.tx ?? ho.tx) + 0.5, ho.ty - 0.25); indoorsSel = { id: selected, name: ag.name, x: p.x, y: p.y }; }
    }
    const cands = labelCands({ zoom: z, agents, villages, prs, indoorsSel, selected, cursor, hover, hoverVil, alt, bubbles });
    placed = layoutLabels(cands, labelBlockers(agents, z), { w, h, measure });
    labelLayer?.render(placed, dpr);
  }

  // contract 1.3 Project.label by project name, kept per view (the label pass runs every drawn frame)
  let labelsView = null, labelsMap = new Map();
  function labelsOf() {
    if (labelsView !== view) { labelsView = view; labelsMap = new Map((view?.projects ?? []).filter(p => p.label).map(p => [p.name, p.label])); }
    return labelsMap;
  }
  /** PRs that hold a venue berth (drawn as ships) per project name, from this poll's assignment. */
  function berthedByProject() {
    const out = new Map();
    for (const id of Object.keys(berths?.prs ?? {})) { const k = id.slice(0, id.lastIndexOf('#')); out.set(k, (out.get(k) || 0) + 1); }
    return out;
  }

  // parity: aria.summary-label
  function updateAria() {
    const loading = !view || (fixtureName && fixtureState === 'loading');
    const label = ariaSummary({ loading, total: view?.agents?.length ?? 0, counts: view?.counts || {}, cursor: cursor ? agentOf(cursor) : null });
    if (cv.getAttribute('aria-label') !== label) cv.setAttribute('aria-label', label);
  }

  // ---------- input (input-ctl.js): click select, dblclick terminal, menus, keys, hover, wheel, drag ----------
  /** What a CSS point on the canvas is (pick.js over the last frame's hits), or null. */
  function pickAt(x, y) {
    if (!world || mode !== 'town') return null;
    const h = pickHit(hits, x, y, { alphaAt });
    return h ? describe(h) : null;
  }
  function describe(h) {
    if (h.kind === 'agent') return { kind: 'agent', id: toServerId(h.id) ?? h.id, actor: h.id, occluded: !!h.occluded };
    const o = world.objects.get(h.id);
    if (h.kind === 'house') return { kind: 'house', id: o?.data?.owner === 'home' ? o.data.agentId ?? null : null, object: h.id };
    return { kind: h.kind, id: null, object: h.id, href: o?.data?.href ?? null, ...(o ? {} : { actor: h.id }) };
  }
  // parity: inp.click-select
  /** A hit -> what input-ctl acts on: an agent (or the home of one), a host panel venue/token, or nothing. */
  function resolve(h) {
    if (!world || mode !== 'town') return null;
    const p = describe(h);
    if (p.kind === 'agent') return { id: p.id };
    // a home picks its agent only while that agent is indoors (classic houseHits: resting homes only)
    if (p.kind === 'house') { const a = p.id ? sim?.actors.get(toOpaqueId(p.id)) : null; return a && (a.flags & 8) ? { id: p.id, house: true } : null; }
    if (PANEL_HIT_KINDS.has(p.kind) && host.openPanel) return { panel: p.href ? `link:${p.href}` : p.actor ? `${p.kind}:${p.actor}` : p.kind };
    return null;
  }
  /** The link of the item a token carries, from a host panel key '<kind>:<actor id>' (null: none, or not a token). */
  function tokenHref(key) {
    const k = typeof key === 'string' ? key : '', i = k.indexOf(':');
    const a = i > 0 && !k.startsWith('link:') ? sim?.actors.get(k.slice(i + 1)) : null;
    return a?.kind === 'token' && typeof a.item === 'string' ? venueHref(view, a.item) : null;
  }
  const centerOfId = id => {
    const a = sim?.actors.get(toOpaqueId(id));
    if (!a) return null;
    if ((a.flags & 8) && a.home != null) { const o = world?.objects.get(a.home); if (o?.door) return { x: o.door.tx + 0.5, y: o.door.ty + 0.5 }; }
    return { x: a.x, y: a.y - 0.5 };
  };
  function screenAt(id) {
    const r = cv.getBoundingClientRect(), oid = toOpaqueId(id), hh = hits.find(x => x.kind === 'agent' && x.id === oid);
    if (!hh) return { el: cv };
    return { x: r.left + (hh.rect[0] + hh.rect[2]) / 2, y: r.top + hh.rect[3] };
  }
  const input = attachInput({
    cv, host: root, camera, alphaAt, resolve, app, screenAt, centerOf: centerOfId,
    getHits: () => hits, pick: pickHit,
    villageAt: (x, y, { any = false } = {}) => {   // Map zoom (any: every zoom): a click on a neighbourhood zooms into it
      if (!world || (!any && camera.cam.z >= 1)) return null;
      const t = camera.cssToTile(x, y), v = villageAtTile(world.villages, t.x, t.y, 1);
      return v ? { name: v.name, x: v.block.x + v.block.w / 2, y: v.block.y + v.block.h / 2, rect: islandRect(v) } : null;
    },
    order: () => bucketOrder(view?.agents || [], id => !!sim?.actors.has(toOpaqueId(id))),
    selected: () => selected,
    isDemoId: id => DEMO && isDemoId(id),
    // a token's panel key ('<kind>:<actor id>') names no link: the host finds its PR's from the item it carries
    openPanel: (href, key) => host.openPanel?.(href ?? tokenHref(key)),
    onChange: s => {
      const vis = s.hover !== hover || s.hoverVil !== hoverVil || s.hoverPanel !== hoverPanel || s.cursor !== cursor;
      ({ hover, hoverVil, hoverPanel, cursor } = s);
      if (vis || camera.userMoved) invalidate();
    },
  });
  // every camera move goes through these events or the zoom buttons: draw the next frame
  const onCanvasMove = () => invalidate();
  const CANVAS_MOVES = ['wheel', 'pointermove', 'pointerup', 'keydown', ...(camera.zooms ? ['gesturechange', 'gestureend'] : [])];
  for (const ev of CANVAS_MOVES) cv.addEventListener(ev, onCanvasMove, { passive: true });
  const offZoom = bindZoomButtons(doc, camera);
  const zoomEls = ['zoom-in', 'zoom-out', 'zoom-reset'].map(id => doc.getElementById(id)).filter(Boolean);
  for (const z of zoomEls) z.addEventListener('click', onCanvasMove);
  // parity: camera.refit-after-peek
  // parity: camera.fit-waits-hidden
  const resizeObs = new win.ResizeObserver(() => { if (world) camera.onResize(); invalidate(); });
  resizeObs.observe(root);
  let released = 0;   // release() calls (describe().loop)
  const onVis = () => invalidate();
  doc.addEventListener('visibilitychange', onVis);

  // parity: vil.resting-indoors
  // Resting stays classic: the sim keeps a resting agent INDOORS (not drawn), its home window lit at night
  // (renderer statusOf -> lighting), zZ over the home at night (effects), and the selected one shown as a ghost at
  // the door (marks) with its tag "(indoors)" there.
  /** Rebuild when the selected agent's project is hidden (quiet): makeView keeps the selected agent's project. Only a
   *  SnapshotSource input can be rebuilt here; a host that sends a built SnapshotView sends a new one itself. */
  function ensureShown(id) {
    if (!id || DEMO || fixture || !latest || isView(latest)) return;
    if (!view?.agents?.some(a => a.id === id) && latest.agents.some(a => a?.id === id)) rebuild();
  }

  // ---------- overlays (overlays/<id>/, host.render): drawn after the world, before the DOM labels ----------
  function runOverlays({ w, h, dpr, cam }) {
    if (!hooks.length && !host.render) return;
    const heads = new Map();
    for (const hh of hits) if (hh.kind === 'agent' && !heads.has(hh.id)) heads.set(hh.id, hh.rect);
    const frame = Object.freeze({ ctx, w, h, dpr, zoom: cam.z, t: sim?.now ?? 0, agents: view?.agents ?? [], selected,
      pointOf: id => { const r = heads.get(toOpaqueId(id)); return r ? { x: (r[0] + r[2]) / 2, y: r[1] } : null; } });
    for (const o of host.render ? [...hooks, { id: 'host.render', draw: host.render }] : hooks) {
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      try { o.draw(frame); } catch (e) { console.warn(`village: overlay ${o.id} failed: ${e.message}`); }
      ctx.restore();
    }
  }

  /** @type {Village} */
  const api = {
    /** A new snapshot: a SnapshotSource (validated; throws SnapshotError) or a built SnapshotView. */
    update(snapshot) {
      if (destroyed) return;
      if (snapshot !== undefined) { if (!isView(snapshot)) assertSnapshot(snapshot); latest = snapshot; }
      rebuild(); invalidate();
    },
    // Town plan sync (main.js "Keep this one"): save this tab's in-memory layout again, so the push sends this tab's town.
    saveLayout() { if (!fixtureName) saveWorld(store, persisted, { demo: DEMO, mod }); },
    // parity: camera.center-on-selected
    setSelected(id, { pan = true } = {}) {
      selected = id;
      cursor = null;
      ensureShown(id);
      syncSelection();
      if (id && pan && (host.canPan ? host.canPan() : true)) { const c = centerOfId(id); if (c) camera.centerOn(c, { animate: true, zoomIn: true }); }
      invalidate();
    },
    setActive(on = true) { if (destroyed) return; wanted = !!on; if (active()) invalidate(); else { win.cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0; } },
    setFps(n) { fps = fpsOf(n); if (destroyed) return; clearTimeout(timer); timer = 0; invalidate(); },
    setMoverFps(n) { moverFps = moverFpsOf(n); if (destroyed) return; clearTimeout(timer); timer = 0; invalidate(); },
    /** Drops the renderer's caches and kept layers now (sprites, ground bakes, Map tiles, actor atlas); the world stays and
     *  the next frame builds what it shows again. For a host whose village is hidden for a while (it cannot rely on a page
     *  timer: WebKit suspends them in a hidden page). */
    release() { if (destroyed || !renderer?.release) return; renderer.release(); released++; },
    /** Draw now, also while not active (a tool's capture of a hidden or covered view): frames until the queued sprites are
     *  built (at most `ms` of raster work), then stop. Draws nothing without a world. Returns the frames drawn. */
    drawNow(ms = 2000) {
      if (destroyed || !world) return 0;
      const t0 = perfNow();
      let n = 0;
      do { draw(); n++; } while ((renderer?.rasterIdle?.(50) ?? 0) > 0 && perfNow() - t0 < ms);
      draw();
      return n + 1;
    },
    /** Registers an overlay; returns its remove function. */
    addOverlay(o) {
      if (!o || typeof o.draw !== 'function') throw new TypeError('addOverlay(overlay): overlay.draw(frame) must be a function');
      hooks.push(o); invalidate();
      return () => { const i = hooks.indexOf(o); if (i >= 0) hooks.splice(i, 1); invalidate(); };
    },
    /** Stops the loop, the timers and any build in progress, and removes the listeners this village added. After it,
     *  update() and setActive() do nothing, so a new village can take over the same canvas. */
    destroy() {
      if (destroyed) return;
      destroyed = true; wanted = false;
      win.cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0; clearTimeout(artTimer); artTimer = 0; idleWork.stop(); camera.stop();
      resizeObs.disconnect(); doc.removeEventListener('visibilitychange', onVis);
      input.detach(); offZoom();
      for (const ev of CANVAS_MOVES) cv.removeEventListener(ev, onCanvasMove, { passive: true });
      for (const z of zoomEls) z.removeEventListener('click', onCanvasMove);
      quietNote?.removeEventListener('click', onQuietClick);
    },
    refit() { if (!camera.userMoved && !selected) camera.home({ animate: false }); invalidate(); },
    // parity: camera.keys
    // 1-9 (a zoom ladder): fly to the islands in name order
    key(k) {
      if (/^[1-9]$/.test(k) && camera.flyTo && world) {
        const v = [...(world.villages || [])].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))[+k - 1];
        if (v && camera.flyTo(islandRect(v))) invalidate();
        return;
      }
      if (camera.key(k)) invalidate();
    },
    // parity: lbl.alt-shows-all-tags
    showAllTags(on) { alt = !!on; invalidate(); },
    setBubbles(on) { bubbles = !!on; invalidate(); },
    // parity: camera.terminal-save-restore
    camera: () => camera.get(),
    // Accepts the engine's own { v: 2, x, y, z } (tiles); a classic camera (world px) only restores the zoom level.
    setCamera(c) { camera.set(c); try { store.set(CAM_KEY, camera.get()); } catch { /* storage unavailable */ } invalidate(); },
    setGridMode(m) { if (MODES.has(m)) { mode = m; invalidate(); } },
    describe() {
      const { w, h } = vp(), cam = camera.cam, css = toCss(cam, w, h), r1 = n => Math.round(n * 10) / 10;
      const rect = (x, y, ww, hh) => ({ x: r1(x), y: r1(y), w: r1(ww), h: r1(hh) });
      const drawn = new Map();
      for (const hh of hits) {
        if (hh.kind !== 'agent') continue;
        const id = toServerId(hh.id) ?? hh.id;
        if (!drawn.has(id)) { const [x0, y0, x1, y1] = hh.rect; drawn.set(id, rect(x0, y0, x1 - x0, y1 - y0)); }
      }
      const labels = labelsOf(), ships = berthedByProject(), art = renderer?.art?.() ?? null;
      // each held berth by project: the PR, its venue berth and tile (where its hull lies)
      const held = new Map();
      for (const [id, b] of Object.entries(berths?.prs ?? {})) {
        const k = id.slice(0, id.lastIndexOf('#'));
        if (!held.has(k)) held.set(k, []);
        // visible: the middle of the berth (where the hull lies) is inside the viewport at this camera
        const c = css(b.tx + 0.5, b.ty + 1.5), visible = c.x >= 0 && c.x <= w && c.y >= 0 && c.y <= h;
        held.get(k).push({ pr: id.slice(id.lastIndexOf('#') + 1), venue: b.venue, berth: b.berth, tx: b.tx, ty: b.ty, face: b.face, visible });
      }
      const projects = (world?.villages ?? []).map(v => {
        const b = v.block, pts = [css(b.x, b.y), css(b.x + b.w, b.y), css(b.x, b.y + b.h), css(b.x + b.w, b.y + b.h)];
        const xs = pts.map(p => p.x), ys = pts.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
        return { name: v.name, label: labels.get(v.name) ?? null, tiles: { x: b.x, y: b.y, w: b.w, h: b.h }, rect: rect(x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0),
          accent: renderer?.accents?.().get(v.name) ?? v.accent ?? null, prs: ships.get(v.name) ?? 0, berths: held.get(v.name) ?? [],
          ...(art?.[v.name] ? { art: art[v.name] } : {}) };
      });
      const agents = (view?.agents ?? []).filter(a => !a.hidden).map(a => ({ id: a.id, name: a.name ?? a.id, project: a.project ?? null,
        bucket: a.bucket, needsYou: !!a.needsYou, rect: drawn.get(a.id) ?? null }));
      return {
        v: 1, camera: { x: r1(cam.x), y: r1(cam.y), z: cam.z }, viewport: { w, h }, snapshotAt: view?.now ?? null,
        layout: view?.layout ?? 'shared', projects, agents,
        labels: placed.map(p => ({ text: p.text, cls: p.cls, x: r1(p.left), y: r1(p.top) })),
        badges: badges.map(b => ({ id: b.id, kind: b.kind, rect: rect(b.l, b.t, b.r - b.l, b.b - b.t) })),
        selected, loop: { active: active(), fps, moverFps, engine: cv.dataset.engine, art: cv.dataset.art, frames: timing.frames, moverFrames, released },
      };
    },
    // parity: debug.villagedebug
    // The classic villageDebug() shape the e2e specs read (view, hits and badges in canvas css px, clusters, items in
    // tiles with wet, townWater, outdoors, homes, iso), plus the engine's own fields.
    debug: () => {
      const actors = actorList(), { w, h } = vp(), cam = camera.cam, toS = id => toServerId(id);
      return Object.defineProperty({
        engine: 2, iso: true, world: mod.id, zoom: cam.z, cam: { ...cam }, mode, demo: DEMO, fixture: fixtureName, t: simT, error: lastError,
        perf: { ...perf, frames: frameStats(), simFrames: frameStats(simMs), sim: simStats(), longestTaskMs, spriteBytes: renderer?.stats?.().bytes ?? 0, onScreen: onScreenCount(actors, w, h) },
        view: { vx: 0, vy: 0, k: 1, px: 1, bw: w, bh: h },
        grid: world ? { ox: world.grid.ox, oy: world.grid.oy, w: world.grid.w, h: world.grid.h, version: world.grid.version } : null,
        villages: world ? world.villages.map(v => ({ name: v.name, tier: v.tier, cap: v.cap, block: { x: v.block.x, y: v.block.y, w: v.block.w, h: v.block.h },
          plaza: v.plaza ?? null, accent: renderer?.accents?.().get(v.name) ?? v.accent ?? null, cx: v.cx, cy: v.cy })) : [],
        square: world?.square ?? null, venues: world?.venues ?? null, berths: berths?.venues ?? null, bounds: world?.bounds ?? null, focus: world?.focus ?? null,
        lint: world ? world.lint : [], objects: world ? world.objects.size : 0, quiet: view?.quiet ?? [],
        events: { active: evfx.size, ...evStats }, actors: sim ? sim.actors.size : 0, hitAreas: hits.length, reuse: { ...reuse },
        hits: debugHits(hits, id => sim?.actors.get(id), toS, PANEL_HIT_KINDS), ...(world ? venueDebug({ world, actors }) : {}), badges: badges.map(({ id, kind, l, t, r, b }) => ({ id, kind, l, t, r, b })),
        clusters: debugClusters(placed), labels: placed.map(p => ({ key: p.key, cls: p.cls, text: p.text, left: p.left, top: p.top })),
        items: world ? debugItems(world, mod) : [], townWater: world ? townWater(world, mod) : null,
        outdoors: debugOutdoors(actors, toS), homes: debugHomes(world), walkers: debugWalkers(actors, sim?.now ?? 0),
        selected: sim?.selected != null ? toS(sim.selected) ?? sim.selected : null, cursor, hover, stepped, sprites: renderer?.stats?.() ?? null,
        art: cv.dataset.art,
        // active: false means the village is not on screen (e.g. the panel is full width): nothing draws
        active: active(), fps, moverFps, moverFrames, timing: { ...timing },
      // pick(x, y): what a CSS point on the canvas is ({ kind, id, ... } | null). Not enumerable, so the snapshot stays
      // serialisable (page.evaluate).
      }, 'pick', { value: (x, y) => pickAt(x, y), enumerable: false });
    },
  };
  // ?debug: deterministic stepping for captures (tools/artpass/lapse.mjs). villageStep(s) advances the sim s seconds in
  // fixed steps, draws once and returns debug(); from the first call on, frames no longer tick the sim in real time.
  if (params.has('debug')) {
    api.dev = {};
    // perf harness (tools/perf/engine-perf.mjs): reset() clears the frame ring and the longest task; poll(flip) flips
    // `flip` fixture agents between two working statuses (no layout change) and runs one poll, returning its ms
    let pollTurn = 0;
    api.dev.perf = {
      reset() { frameN = 0; if (longestTaskMs != null) longestTaskMs = 0; },
      // trace(true) starts a per-frame log [t, drawMs, zoom, rasterN, rasterMs, queued, pending]; trace(false) returns it
      trace(on = true) { const t = trace; trace = on ? [] : null; return t; },
      // keep(false): the renderer always draws the whole view (no kept layers), for A/B checks; keep(true) restores
      keep(on = true) { renderer?.setKeep?.(on); invalidate(); },
      // atlas(false): Map zoom draws each actor from its own frame (no actor atlas), for A/B checks; atlas(true) restores
      atlas(on = true) { renderer?.setAtlas?.(on); invalidate(); },
      poll(flip = 0) {
        const list = fixture?.agents ?? [];
        for (let i = 0, k = 0; i < list.length && k < flip; i++) {
          const a = list[(i * 7 + pollTurn) % list.length];
          if (a.bucket === 'building' || a.bucket === 'waiting') { a.bucket = a.bucket === 'building' ? 'waiting' : 'building'; k++; }
        }
        pollTurn++;
        const t0 = perfNow();
        api.update();
        return +(perfNow() - t0).toFixed(3);
      },
    };
    api.dev.step = s => {
      stepped = true;
      if (sim) { if (sim.step) sim.step(s); else for (let i = 0, n = Math.round((+s || 0) / STEP_S); i < n; i++) sim.tick(STEP_S); }
      if (raf) { win.cancelAnimationFrame(raf); raf = 0; }
      draw({ tick: false });
      return api.debug();
    };
  }
  return api;
}
