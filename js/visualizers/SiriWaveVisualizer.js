import { BaseVisualizer } from './BaseVisualizer.js';

/** Siri-style symmetric envelope blobs, amplitude driven by voice/mid band. */
export class SiriWaveVisualizer extends BaseVisualizer {
  static id = 'siri';
  static label = 'Siri Wave';
  static icon = '◠◡';

  constructor(app) {
    super(app);
    this.smooth = 0;
  }

  draw(ctx, frame) {
    const wI = this.settings.get('waveIntensity');
    const [sx, sy] = this.sway(frame.time);
    const cy = this.H / 2 + sy;

    // envelope follows energy with fast attack, slow release
    const target = Math.min(1, frame.energy * 1.4 + frame.bass * 0.4);
    const rate = target > this.smooth ? 12 : 3.5;
    this.smooth += (target - this.smooth) * Math.min(1, frame.dt * rate);
    const amp = (this.H * 0.04 + this.smooth * this.H * 0.24) * wI;

    const LAYERS = [
      { k: 1.0, speed: 1.0, alpha: 0.95, width: 3.5, t: 0.15 },
      { k: 0.72, speed: -1.4, alpha: 0.6, width: 2.5, t: 0.45 },
      { k: 0.5, speed: 1.9, alpha: 0.45, width: 2, t: 0.75 },
      { k: 0.34, speed: -2.6, alpha: 0.3, width: 1.5, t: 0.95 },
    ];

    ctx.save();
    ctx.translate(sx, 0);
    ctx.lineCap = 'round';
    ctx.shadowBlur = this.glowPx();
    ctx.globalCompositeOperation = 'lighter';

    for (const L of LAYERS) {
      const col = this.color(L.t, L.alpha);
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.lineWidth = L.width;

      // draw the +envelope and −envelope as filled-ish strokes
      for (const sign of [1, -1]) {
        ctx.beginPath();
        const STEPS = 120;
        for (let i = 0; i <= STEPS; i++) {
          const t = i / STEPS;
          const x = t * this.W;
          // Siri attenuation: bell curve centered on screen
          const g = Math.pow(4 * t * (1 - t), 2.2);
          const phase = frame.time * 3.2 * L.speed + L.t * 9;
          const y = cy + sign * Math.abs(Math.sin(t * Math.PI * 5 + phase)) * amp * g * L.k;
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // center line
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = this.color(0.5, 0.25);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(this.W, cy);
    ctx.stroke();
    ctx.restore();
  }
}
