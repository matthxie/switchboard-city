// Message-traffic overlay: a thin line between two agents that have a pending message, with a small dot that moves
// along it. Quiet on purpose: 2 px, one accent colour, no glow. Off by default: a host passes it as options.traffic
// or village.addOverlay. Pure drawing: the dot position is a function of frame.t, never the wall clock.

const ACCENT = '#3d7be0';
const PERIOD_S = 3;   // seconds for the dot to go from one agent to the other

/** Dot position along a line, 0..1, from the sim clock t (seconds). `phase` offsets edges so they do not move in step. */
export const progress = (t, phase = 0) => (((t / PERIOD_S + phase) % 1) + 1) % 1;

/**
 * @param {{ edges: () => Array<{ from: string, to: string }> }} opts   edges are agent ids; read on every frame
 * @returns {{ id: 'message-traffic', draw(frame: object): void }}
 */
export default function createTrafficOverlay({ edges } = {}) {
  if (typeof edges !== 'function') throw new TypeError('createTrafficOverlay({ edges }): edges must be a function returning [{ from, to }] agent ids');
  return {
    id: 'message-traffic',
    draw(frame) {
      const { ctx, pointOf, t } = frame;
      const list = edges() || [];
      ctx.save();
      ctx.strokeStyle = ACCENT;
      ctx.fillStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.55;
      list.forEach((e, i) => {
        const a = pointOf(e.from), b = pointOf(e.to);
        if (!a || !b) return;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        const p = progress(t, i / Math.max(1, list.length));
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.55;
      });
      ctx.restore();
    },
  };
}
