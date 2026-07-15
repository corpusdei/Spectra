import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * Pulse rings: concentric band rings breathe with their frequency range,
 * and every beat launches an expanding shockwave ring.
 */
export class RingsVisualizer extends BaseVisualizer {
  static id = 'rings';
  static label = 'Pulse Rings';
  static icon = '◌';

  constructor(app) {
    super(app);
    this.waves = [];   // beat shockwaves
    this.angle = 0;
  }

  onActivate() { this.waves.length = 0; }

  draw(ctx, frame) {
    const RINGS = 7;
    const bins = frame.bins(RINGS);
    const wI = this.settings.get('waveIntensity');
    this.angle += this.settings.get('rotationSpeed') * frame.dt;

    const [sx, sy] = this.sway(frame.time);
    const cx = this.CX + sx, cy = this.CY + sy;
    const unit = Math.min(this.W, this.H) * 0.055;

    if (frame.beat) this.waves.push({ r: unit, a: 0.8 });

    ctx.save();
    ctx.shadowBlur = this.glowPx(0.7);

    // concentric band rings — dashed arcs, gap rotates
    for (let i = 0; i < RINGS; i++) {
      const v = bins[i];
      const baseR = unit * (1.6 + i * 1.35);
      const r = baseR * (1 + v * 0.35 * wI);
      const col = this.color(i / (RINGS - 1), 0.25 + v * 0.75);
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.lineWidth = 2 + v * 10 * wI;

      const segs = 3 + i;
      const segSpan = (Math.PI * 2) / segs;
      const open = segSpan * 0.18;
      const dir = i % 2 ? 1 : -1;
      for (let sIdx = 0; sIdx < segs; sIdx++) {
        const a0 = sIdx * segSpan + this.angle * dir * (0.4 + i * 0.12);
        ctx.beginPath();
        ctx.arc(cx, cy, r, a0 + open / 2, a0 + segSpan - open / 2);
        ctx.stroke();
      }
    }

    // beat shockwaves
    const speed = unit * (6 + frame.energy * 6);
    for (const w of this.waves) {
      w.r += speed * frame.dt;
      w.a -= frame.dt * 0.9;
      if (w.a <= 0) continue;
      ctx.strokeStyle = this.color(0.9, w.a);
      ctx.shadowColor = ctx.strokeStyle;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, w.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    this.waves = this.waves.filter((w) => w.a > 0);

    // center dot follows overall energy
    const coreR = unit * (0.5 + frame.energy * 1.1);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
    g.addColorStop(0, this.color(0.15, 0.95));
    g.addColorStop(1, this.color(0.35, 0));
    ctx.shadowBlur = 0;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
