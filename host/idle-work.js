// Between-frames work of the engine loop (host/village.js). Pure and DOM-free: the timers are injected so node tests run it.
//
//   createIdleWork({ renderer, canRun, invalidate, setTimeout?, clearTimeout?, idle? }) -> { rasterSoon(), prefetchSoon(), stop() }
//     renderer()  -> the renderer or null (rasterIdle, prefetchIdle, wantsPrefetch, stats)
//     canRun()    -> false while the view is hidden or not the town (a slice that comes due then does nothing)
//     invalidate()   asks for a frame
//     idle(cb)       runs cb(ms) in idle time (requestIdleCallback, else a 16 ms timer)
//
// rasterSoon: sprites still queued after a frame are built between frames, a slice at a time (renderer.rasterIdle), never
// inside one; a slice that built anything asks for a frame to show it.
// prefetchSoon: once the view shows everything (nothing queued, pending or flat), idle time pre-rasters the next zoom step
// and the pan margin (renderer.prefetchIdle), a few ms per idle callback. It draws nothing, so it never asks for a frame.
// stop(): clears the raster timer; a slice that comes due later does nothing, and nothing new is scheduled.
// At Map zoom a prefetch slice queues the sprites of the ring tiles it gathers (they are built by rasterIdle, never inside
// the gather). So a prefetch slice that leaves sprites queued starts the raster slices itself, and the raster slices
// hand back to prefetch once the queue is empty: no frame may come (a still view on demand), and without this the queue
// waited for one for ever and wantsPrefetch stayed false.
export const RASTER_SLICE_MS = 8, PREFETCH_SLICE_MS = 6;

const defaultIdle = typeof requestIdleCallback === 'function'
  ? cb => requestIdleCallback(d => cb(Math.min(PREFETCH_SLICE_MS, Math.max(1, d.timeRemaining()))), { timeout: 1000 })
  : cb => setTimeout(() => cb(PREFETCH_SLICE_MS), 16);

export function createIdleWork({ renderer, canRun, invalidate, setTimeout: later = setTimeout, clearTimeout: unlater = clearTimeout, idle = defaultIdle }) {
  let rasterTimer = 0, prefetchId = 0, stopped = false;
  const queued = r => r.stats?.().queued > 0;
  function rasterSoon() {
    const r = renderer();
    if (stopped || rasterTimer || !r?.rasterIdle) return;
    const st = r.stats?.();
    if (!(st?.queued > 0 || st?.groundPending > 0)) return;
    rasterTimer = later(() => {
      rasterTimer = 0;
      const r = renderer();
      if (stopped || !r || !canRun()) return;
      const n = r.rasterIdle(RASTER_SLICE_MS);
      if (n > 0) invalidate();
      // queued sprites keep the slices going; flat ground only while a slice still bakes (frames ask again anyway)
      if (n > 0 || queued(r)) rasterSoon();
      prefetchSoon();   // a no-op while a slice is due or the view is not complete
    }, 0) || -1;
  }
  function prefetchSoon() {
    if (stopped || prefetchId || rasterTimer || !renderer()?.wantsPrefetch?.()) return;
    prefetchId = idle(ms => {
      prefetchId = 0;
      const r = renderer();
      if (stopped || !r || !canRun() || !r.wantsPrefetch?.()) return;
      const more = r.prefetchIdle(ms).more;
      if (queued(r)) rasterSoon();
      else if (more) prefetchSoon();
    }) || -1;
  }
  function stop() { stopped = true; if (rasterTimer && rasterTimer !== -1) unlater(rasterTimer); rasterTimer = 0; }
  return { rasterSoon, prefetchSoon, stop };
}
