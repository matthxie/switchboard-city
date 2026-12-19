// createVillage (host/village.js) over a small fake DOM: no browser, no new dependencies. The fake counts listeners, so a
// test can see what a village leaves behind, and its rAF queue runs only when a test flushes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createVillage } from '../village.js';
import { SnapshotError } from '../../contract/index.js';

// ---- the fake DOM
function fakeCtx() {
  const fns = {
    measureText: t => ({ width: String(t).length * 6 }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false,
  };
  const props = {};
  return new Proxy(props, {
    get: (t, k) => (k in fns ? fns[k] : k in t ? t[k] : () => {}),
    set: (t, k, v) => { t[k] = v; return true; },
  });
}

function fakeDom() {
  const all = [];
  const listening = new Map();   // node -> Map(type -> Set(fn))
  const on = node => {
    node.addEventListener = (type, fn) => {
      const m = listening.get(node) ?? listening.set(node, new Map()).get(node);
      (m.get(type) ?? m.set(type, new Set()).get(type)).add(fn);
    };
    node.removeEventListener = (type, fn) => { listening.get(node)?.get(type)?.delete(fn); };
    node.dispatch = (type, ev = {}) => { for (const fn of [...(listening.get(node)?.get(type) ?? [])]) fn({ type, target: node, ...ev }); };
    return node;
  };
  const doc = on({ hidden: false, defaultView: null, getElementById: id => all.find(e => e.id === id) ?? null });
  const element = (tag, id) => {
    const e = on({
      tagName: tag.toUpperCase(), id, dataset: {}, style: {}, hidden: false, clientWidth: 800, clientHeight: 600, width: 0, height: 0,
      innerHTML: '', attrs: {}, ownerDocument: doc,
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600, x: 0, y: 0 }),
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      replaceChildren() {}, appendChild(c) { return c; }, setPointerCapture() {}, releasePointerCapture() {}, focus() {},
      closest(sel) { return sel === 'button' && this.tagName === 'BUTTON' ? this : null; },
      getContext() { return (this.ctx ??= fakeCtx()); },
    });
    if (id) all.push(e);
    return e;
  };
  doc.createElement = tag => element(tag);
  let rafN = 0;
  const rafs = new Map();
  const win = {
    devicePixelRatio: 1, performance: globalThis.performance,
    requestAnimationFrame: fn => { rafs.set(++rafN, fn); return rafN; },
    cancelAnimationFrame: id => { rafs.delete(id); },
    ResizeObserver: class { observe() {} disconnect() { this.off = true; } },
    fetch: () => Promise.reject(new Error('no network')),
  };
  doc.defaultView = win;
  const root = element('div', 'village'), cv = element('canvas', 'cv'), quietNote = element('div', 'quiet-note');
  const zoom = ['zoom-in', 'zoom-out', 'zoom-reset'].map(id => element('button', id));
  /** Runs the queued animation frames (a frame may queue the next; runs at most `n` rounds). */
  const flush = (n = 3) => { for (let i = 0; i < n && rafs.size; i++) { const fns = [...rafs.values()]; rafs.clear(); for (const fn of fns) fn(performance.now()); } };
  /** Listener count on a node (all types). */
  const count = node => [...(listening.get(node)?.values() ?? [])].reduce((s, set) => s + set.size, 0);
  return { doc, win, root, cv, quietNote, zoom, flush, count, rafs, element };
}

// the renderer makes offscreen canvases from the global document (AGENTS.md, known ambient reads)
globalThis.document ??= fakeDom().doc;

const NOW = 1_794_484_800_000;
const agents = (n = 3, project = 'alpha-service') => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, name: `agent-${i}`, project, bucket: 'building' }));
const snap = (o = {}) => ({ now: NOW, agents: agents(), ...o });

function mount({ dom = fakeDom(), host = {}, search = '?slice=0', ...opts } = {}) {
  const calls = { select: [], activate: [], menu: [] };
  const v = createVillage({
    select: (...a) => calls.select.push(a), activate: (...a) => calls.activate.push(a), menu: (...a) => calls.menu.push(a), ...host,
  }, { elements: { root: dom.root, canvas: dom.cv, labels: null, quietNote: dom.quietNote, doc: dom.doc }, clock: { now: () => NOW }, dev: { search }, ...opts });
  return { v, dom, calls };
}

test('update: an invalid source throws a SnapshotError and keeps the last good one', () => {
  const { v, dom } = mount();
  v.update(snap());
  assert.equal(v.debug().villages.length, 1);
  assert.throws(() => v.update({ agents: 'nope' }), SnapshotError);
  assert.throws(() => v.update({ agents: [{ name: 'no id' }] }), SnapshotError);
  v.update();
  assert.equal(v.debug().villages.length, 1, 'a rebuild after a bad update still draws the last good snapshot');
  dom.flush();
  assert.equal(dom.cv.dataset.engine, 'ready');
  v.destroy();
});

test('destroy: removes every listener the village added and stops later rebuilds and updates', () => {
  const dom = fakeDom();
  const before = { cv: dom.cv, doc: dom.doc, quietNote: dom.quietNote, ...Object.fromEntries(dom.zoom.map(z => [z.id, z])) };
  const { v, calls } = mount({ dom });
  v.update(snap());
  dom.flush();
  assert.ok(dom.count(dom.cv) > 0 && dom.count(dom.quietNote) > 0 && dom.zoom.every(z => dom.count(z) > 0));
  v.destroy();
  for (const [name, node] of Object.entries(before)) assert.equal(dom.count(node), 0, `${name} keeps no listener`);
  // the canvas is reused by a new village: input on it reaches only the new one
  dom.cv.dataset.engine = 'new';
  v.update(snap({ agents: agents(5) }));
  v.update();
  assert.equal(dom.rafs.size, 0, 'no frame is asked for after destroy');
  assert.equal(dom.cv.dataset.engine, 'new', 'an update after destroy does not touch the canvas');
  dom.cv.dispatch('click', { clientX: 400, clientY: 300, button: 0 });
  assert.equal(calls.select.length, 0);
});

test('destroy: a cold build still in its slices stops and does not mark a reused canvas', async () => {
  const dom = fakeDom();
  const { v } = mount({ dom, search: '' });   // sliced cold build
  const real = performance.now, t0 = real.call(performance);
  let n = 0;
  performance.now = () => t0 + 20 * n++;   // every step crosses the 16 ms slice budget, so the build yields after each
  try { v.update(snap()); } finally { performance.now = real; }
  v.destroy();
  dom.cv.dataset.engine = 'new';
  for (let i = 0; i < 50; i++) await new Promise(r => setTimeout(r, 0));
  assert.equal(dom.cv.dataset.engine, 'new');
  assert.equal(v.debug().villages.length, 0, 'the build stopped at destroy');
});

test('the default (memory) store: the same snapshot draws the same town on every load', () => {
  const town = now => {
    const { v, dom } = mount({ clock: { now: () => now }, search: '?slice=0&debug' });
    const s = snap({ agents: [...agents(4, 'alpha-service'), ...agents(3, 'beta-app').map(a => ({ ...a, id: `b${a.id}` }))] });
    v.update(s);
    const d = v.dev.step(5);
    v.destroy();
    void dom;
    return JSON.stringify({ villages: d.villages, homes: d.homes, outdoors: d.outdoors, walkers: d.walkers });
  };
  assert.equal(town(NOW), town(NOW + 86_400_000), 'a reload a day later draws the same town');
});

test("a host store keeps Agentville's per-install seed (from the clock) and random salt, stored once", async () => {
  const { memoryStore } = await import('../store.js');
  const { hash } = await import('../../engine/index.js');
  const store = memoryStore();
  const { v } = mount({ store });
  v.update(snap());
  assert.equal(store.get('va.engine2.seed'), hash(`va.engine2:${NOW}`));
  assert.match(store.get('va.engine2.salt'), /^[0-9a-f]{32}$/);
  assert.notEqual(store.get('va.engine2.salt'), '5eed0000000000000000000000000000');
  v.destroy();
});

test('actor art keeps its first-seen order in the host store, not in localStorage', async () => {
  const { memoryStore } = await import('../store.js');
  const writes = [];
  const fakeLocal = { getItem: () => null, setItem: k => writes.push(k), removeItem() {} };
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: fakeLocal, configurable: true, writable: true });
  try {
    const store = memoryStore();
    const { v } = mount({ store });
    v.update(snap());
    v.update(snap({ agents: agents(4) }));   // the renderer notes each snapshot's agents once it exists
    assert.equal(store.get('va.engine2.seen', null)?.ids?.length, 4, 'the agents are in the host store');
    assert.deepEqual(writes, [], 'nothing is written to localStorage');
    v.destroy();
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete globalThis.localStorage;
  }
});

test('update(source) builds the view once (it validates the source, then the rebuild makes the view)', async () => {
  const { assertSnapshot, makeView } = await import('../../contract/index.js');
  // reads of src.projects: the validator reads it V times, makeView M times
  const counted = () => {
    const c = { n: 0 };
    const src = new Proxy(snap({ projects: [{ name: 'alpha-service' }] }), { get: (t, k) => { if (k === 'projects') c.n++; return t[k]; } });
    return { c, src };
  };
  const reads = fn => { const { c, src } = counted(); fn(src); return c.n; };
  const V = reads(assertSnapshot), M = reads(s => makeView(s, { now: NOW }));
  assert.ok(M > 0);
  const { v } = mount();
  const { c, src } = counted();
  v.update(src);
  assert.equal(c.n, 2 * V + M, 'validated twice (update, then the rebuild) and made into a view once');
  v.destroy();
});

test('setSelected: selects the agent on the sim, pans only when the host allows it, and null clears it', () => {
  let canPan = false;
  const { v, dom } = mount({ host: { canPan: () => canPan } });
  v.update(snap());
  dom.flush();
  const cam0 = v.camera();
  v.setSelected('a1');
  assert.equal(v.debug().selected, 'a1');
  dom.flush();
  assert.deepEqual(v.camera(), cam0, 'canPan() false: the camera stays');
  canPan = true;
  v.setSelected('a2');
  for (let i = 0; i < 20; i++) dom.flush();
  assert.equal(v.debug().selected, 'a2');
  assert.notDeepEqual(v.camera(), cam0, 'canPan() true: the camera moves to the agent');
  v.setSelected(null);
  assert.equal(v.debug().selected, null);
  v.destroy();
});

test('addOverlay: draws on each frame until its remove function is called; a bad overlay throws', () => {
  const { v, dom } = mount();
  v.update(snap());
  const frames = [];
  const remove = v.addOverlay({ id: 'probe', draw: f => frames.push(f) });
  dom.flush(1);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].agents.length, 3);
  assert.equal(typeof frames[0].pointOf, 'function');
  remove();
  v.setBubbles(false);   // asks for a frame
  dom.flush(1);
  assert.equal(frames.length, 1, 'no draw after remove');
  assert.throws(() => v.addOverlay({ id: 'bad' }), TypeError);
  v.destroy();
});

test("the OS reduced-motion setting applies at once, as in Agentville's engine (no update needed)", () => {
  const dom = fakeDom();
  const mq = { matches: false, addEventListener() {}, removeEventListener() {} };
  dom.win.matchMedia = q => (q === '(prefers-reduced-motion: reduce)' ? mq : { matches: false });
  const { v } = mount({ dom });
  v.update(snap({ reduceMotion: false }));
  dom.flush();
  const at = () => { const c = v.debug().cam; return [c.x, c.y]; };   // the drawn camera (camera() gives a tween's end)
  const cam0 = at();
  mq.matches = true;   // the viewer turns on reduced motion; no new snapshot yet
  v.setSelected('a1');
  assert.notDeepEqual(at(), cam0, 'the pan to the agent is instant, not a tween');
  v.destroy();
});

test('options.fps and setFps: the host caps the ambient frame rate; bad values keep the default', () => {
  const fpsOf = opts => { const { v } = mount(opts); const f = v.debug().fps; v.destroy(); return f; };
  assert.equal(fpsOf({}), 8, 'default: 8 fps, as Agentville');
  assert.equal(fpsOf({ fps: 4 }), 4);
  assert.equal(fpsOf({ fps: 0 }), 0, '0: frames only on a change');
  assert.equal(fpsOf({ fps: 'x' }), 8);
  assert.equal(fpsOf({ fps: 120 }), 60);
  const { v } = mount({ fps: 0 });
  v.setFps(2);
  assert.equal(v.debug().fps, 2);
  v.destroy();
  v.setFps(5);   // after destroy: no frame, no throw
});

test('options.moverFps and setMoverFps: the movers own rate, off by default, at most 60', () => {
  const of = opts => { const { v } = mount(opts); const f = v.debug().moverFps; v.destroy(); return f; };
  assert.equal(of({}), 0, 'default: off, the movers ride the ambient frames');
  assert.equal(of({ moverFps: 30 }), 30);
  assert.equal(of({ moverFps: 'x' }), 0);
  assert.equal(of({ moverFps: 240 }), 60);
  const { v } = mount({ moverFps: 30 });
  v.setMoverFps(0);
  assert.equal(v.debug().moverFps, 0);
  assert.equal(v.describe().loop.moverFps, 0);
  assert.equal(v.describe().loop.moverFrames, 0, 'no mover-only frame without movers');
  v.destroy();
  v.setMoverFps(5);   // after destroy: no frame, no throw
});

test('describe: the drawn scene as plain JSON (projects, agents, labels, badges, camera, loop)', () => {
  const { v, dom } = mount();
  assert.deepEqual(v.describe().projects, [], 'nothing built yet');
  v.update(snap({ agents: [...agents(2), { id: 'n1', name: 'needs-1', project: 'alpha-service', bucket: 'waiting', needsYou: true }] }));
  dom.flush();
  const d = v.describe();
  assert.equal(d.v, 1);
  assert.equal(d.layout, 'shared');
  assert.equal(d.snapshotAt, NOW);
  assert.deepEqual(d.projects.map(p => p.name), ['alpha-service']);
  assert.ok(d.projects[0].tiles.w > 0 && d.projects[0].rect.w > 0);
  assert.equal(d.projects[0].label, null, 'no label: the sign shows the name');
  assert.equal(d.projects[0].prs, 0, 'no ships');
  assert.deepEqual(d.agents.map(a => [a.id, a.needsYou]), [['a0', false], ['a1', false], ['n1', true]]);
  assert.equal(d.loop.engine, 'ready');
  assert.equal(d.loop.fps, 8);
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d, 'serialisable');
  v.destroy();
});

test('describe: each project has its label (contract 1.3) and the number of its PRs drawn as ships at its own jetty', () => {
  const { v, dom } = mount();
  const crew = (p, n) => agents(n, p).map(a => ({ ...a, id: `${p}-${a.id}` }));
  v.update(snap({
    layout: 'apart', agents: [...crew('ana', 2), ...crew('ben', 3), ...crew('cy', 2)],
    projects: [{ name: 'ana' }, { name: 'ben', label: 'Ben Rock' }, { name: 'cy', label: 'Cy\nsecond line' }],
    dock: { loading: [7, 8].map(id => ({ id, agentId: 'ben-a0' })).concat([1, 2, 3, 4, 5].map(id => ({ id, agentId: 'cy-a1' }))),
      sailed: [{ id: 9, agentId: 'cy-a0' }] },
  }));
  dom.flush();
  const d = v.describe();
  assert.equal(d.layout, 'apart');
  const by = Object.fromEntries(d.projects.map(p => [p.name, [p.label, p.prs]]));
  assert.deepEqual(by, { ana: [null, 0], ben: ['Ben Rock', 2], cy: ['Cy', 5] }, 'a merged PR is not a ship');
  const held = Object.fromEntries(d.projects.map(p => [p.name, p.berths.length]));
  assert.deepEqual(held, { ana: 0, ben: 2, cy: 5 }, 'each ship with its berth');
  assert.ok(d.projects.every(p => p.berths.every(b => Number.isFinite(b.tx) && Number.isFinite(b.ty) && typeof b.berth === 'string')));
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d, 'serialisable');
  v.destroy();
});

test("options.memory and release(): the renderer takes the budgets; release() drops its caches and the next frame draws again", () => {
  const { v, dom } = mount({ memory: 'low' });
  v.release();   // before the first build: no renderer yet, nothing to drop
  assert.equal(v.describe().loop.released, 0);
  v.update(snap());
  dom.flush();
  assert.equal(v.debug().sprites.mapStore, null, "'low' opens no Map tile store");
  const frames = v.describe().loop.frames;
  v.setActive(false);
  v.release();
  assert.equal(v.describe().loop.released, 1);
  assert.equal(v.debug().sprites.entries, 0, 'the sprite cache is empty');
  v.setActive(true);
  dom.flush();
  assert.ok(v.describe().loop.frames > frames, 'shown again: it draws');
  v.destroy();
  v.release();   // after destroy: nothing
  assert.equal(v.describe().loop.released, 1);
});

test('drawNow: draws the current camera also while not active; nothing without a world', () => {
  const { v, dom } = mount();
  assert.equal(v.drawNow(), 0, 'no world yet');
  v.update(snap({ agents: agents(2) }));
  dom.flush();
  v.setActive(false);
  const before = v.debug().timing.frames;
  assert.ok(v.drawNow() >= 2);
  assert.ok(v.debug().timing.frames > before, 'it drew while inactive');
  v.destroy();
  assert.equal(v.drawNow(), 0, 'after destroy: nothing');
});
