// The page side of the macOS app: keeps the roster the app sends (only changes), runs the Switchboard adapter and the
// village. Summaries, branches and repos never reach the page; a click sends the agent id back to the app.
import { createVillage } from './pkg/index.js';
import switchboard, { trafficEdges } from './pkg/adapters/switchboard/index.js';
import createTrafficOverlay from './pkg/overlays/message-traffic/index.js';

const post = msg => globalThis.webkit?.messageHandlers?.sb?.postMessage(msg);
const fps = Number(new URLSearchParams(location.search).get('fps') ?? 4);
const sessions = new Map();   // id -> { id, e, h, s, b }
let exchanges = [], edges = [], village = null;

const input = () => ({
  sessions: [...sessions.values()].map(s => ({ engineerHandle: s.e, handle: s.h, status: s.s, lastHeartbeat: s.b })),
  exchanges,
});

function draw() {
  const roster = input();
  edges = trafficEdges(roster);
  village.update(switchboard.toSnapshot(roster, { now: Date.now() }));
}

try {
  village = createVillage({
    select(id) { village.setSelected(id, { pan: false }); post({ select: id ?? null }); },
    activate() {},
  }, { fps, traffic: createTrafficOverlay({ edges: () => edges }) });
} catch (e) { console.error(e); }

globalThis.sb = {
  apply(d) {
    for (const id of d.remove ?? []) sessions.delete(id);
    for (const s of d.upsert ?? []) sessions.set(s.id, s);
    if (d.exchanges) exchanges = d.exchanges;
    try { draw(); } catch (e) { console.error(e); }
  },
  setActive(on) { village?.setActive(on); },
  setFps(n) { village?.setFps(n); },
  // for the build checks (SBCITY_SNAPSHOT): engine state and cache sizes, no roster text
  stats() {
    const d = village?.debug?.() ?? {};
    const sp = d.sprites ?? {};
    return JSON.stringify({ engine: document.getElementById('cv').dataset.engine, art: d.art, active: d.active, fps: d.fps,
      dpr: devicePixelRatio, villages: d.villages?.length, actors: d.actors, frames: d.perf?.frames,
      sprites: { entries: sp.entries, bytes: sp.bytes, keys: sp.keys, pending: sp.pending, queued: sp.queued },
      mapTiles: sp.mapTiles && { tiles: sp.mapTiles.tiles, bytes: sp.mapTiles.bytes }, actorDoll: sp.actorDoll?.bytes,
      canvas: [document.getElementById('cv').width, document.getElementById('cv').height] });
  },
};
post({ ready: true });
