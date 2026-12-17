// Template overlay. Copy this folder to overlays/<id>, rename the id, and fill in draw().
// An overlay imports only ../../contract/index.js and its own files. Draw from `frame` only: no wall clock, no
// Math.random (frame.t is the sim clock in seconds). draw() must not throw.

/** @param {{ edges?: () => object[] }} [opts]   whatever data the host passes in */
export default function createOverlay(opts = {}) {
  return {
    id: '__ID__',
    /** @param {{ ctx: CanvasRenderingContext2D, w: number, h: number, t: number, agents: object[], pointOf: (id: string) => ({ x: number, y: number } | null) }} frame */
    draw(frame) {
      const { ctx } = frame;
      ctx.save();
      // draw here, in CSS px
      ctx.restore();
    },
  };
}
