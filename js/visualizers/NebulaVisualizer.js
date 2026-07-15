import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * Nebula: large soft radial blobs drifting slowly; each blob is bound to a
 * band and inflates/brightens with it. Dreamy ambient mode.
 */
export class NebulaVisualizer extends BaseVisualizer {
  static id = 'nebula';
  static label = 'Nebula';
  static icon = '☁';

  constructor(app) {
    super(app);
    this.blobs = [];
  }

  onActivate() { this.blobs.length = 0; }

  _spawn() {
    return {
      x: Math.random(), y: Math.random(),
      dx: (Math.random() - 0.5) * 0.02,
      dy: (Math.random() - 0.5) * 0.02,
      band: Math.random(),
      seed: Math.random() * 20,
      scale: 0.5 + Math.random() * 1.1,
    };
  }

  draw(ctx, frame) {
    const s = this.settings;
    const want = Math.round(Math.min(46, Math.max(10, s.get('particleCount') / 24)) * this.app.quality);
    const N = 24;
    const bins = frame.bins(N);
    const speed = s.get('particleSpeed');
    const wI = s.get('waveIntensity');

    while (this.blobs.length < want) this.blobs.push(this._spawn());
    if (this.blobs.length > want) this.blobs.length = want;

    const base = Math.min(this.W, this.H);
    const [sx, sy] = this.sway(frame.time, 1.4);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    for (const b of this.blobs) {
      const v = bins[Math.floor(b.band * (N - 1))];
      b.x += b.dx * frame.dt * speed + Math.sin(frame.time * 0.2 + b.seed) * 0.0004;
      b.y += b.dy * frame.dt * speed + Math.cos(frame.time * 0.17 + b.seed) * 0.0004;
      if (b.x < -0.2) b.x = 1.2; else if (b.x > 1.2) b.x = -0.2;
      if (b.y < -0.2) b.y = 1.2; else if (b.y > 1.2) b.y = -0.2;

      const r = base * (0.05 + b.scale * 0.09) * (1 + v * 1.4 * wI);
      const x = b.x * this.W + sx, y = b.y * this.H + sy;
      const alpha = 0.05 + v * 0.3;

      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, this.color(b.band, alpha));
      g.addColorStop(0.6, this.color((b.band + 0.2) % 1, alpha * 0.4));
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // bright core sparks on treble
    if (frame.treble > 0.25) {
      const n = Math.floor(frame.treble * 14);
      for (let i = 0; i < n; i++) {
        const x = Math.random() * this.W, y = Math.random() * this.H;
        const r = 0.5 + Math.random() * 1.8;
        ctx.fillStyle = this.color(Math.random(), 0.35 + frame.treble * 0.4);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
