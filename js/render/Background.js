import { cssColorAt } from '../config/palettes.js';

/**
 * Background layer: drawn each frame under the visualizer, mildly
 * audio-reactive. Modes: none | gradient | stars | aurora.
 */
export class Background {
  constructor(app) {
    this.app = app;
    this.settings = app.settings;
    this.stars = [];
  }

  _ensureStars() {
    const want = 140;
    while (this.stars.length < want) {
      this.stars.push({
        x: Math.random(), y: Math.random(),
        z: 0.2 + Math.random() * 0.8,
        tw: Math.random() * 10,
      });
    }
  }

  draw(ctx, frame) {
    const mode = this.settings.get('background');
    if (mode === 'none') return;
    const k = this.settings.get('bgIntensity');
    if (k < 0.01) return;
    const pal = this.settings.get('palette');
    const W = this.app.width, H = this.app.height;
    const energy = frame ? frame.energy : 0;

    if (mode === 'gradient') {
      const g = ctx.createRadialGradient(W / 2, H * 0.55, 0, W / 2, H * 0.55, Math.max(W, H) * 0.8);
      g.addColorStop(0, cssColorAt(pal, 0.15, this.settings, 0.10 * k * (1 + energy)));
      g.addColorStop(0.55, cssColorAt(pal, 0.7, this.settings, 0.05 * k));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    } else if (mode === 'stars') {
      this._ensureStars();
      const t = frame ? frame.time : 0;
      ctx.save();
      for (const s of this.stars) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.6 + s.z) + s.tw));
        const flash = frame && frame.beat ? 1.6 : 1;
        ctx.fillStyle = `rgba(220,228,255,${(0.12 + 0.3 * s.z) * tw * k * flash})`;
        const r = s.z * 1.6 * flash;
        ctx.fillRect(s.x * W, s.y * H, r, r);
      }
      ctx.restore();
    } else if (mode === 'aurora') {
      const t = frame ? frame.time : 0;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let band = 0; band < 3; band++) {
        const yBase = H * (0.2 + band * 0.28);
        const grad = ctx.createLinearGradient(0, yBase - H * 0.18, 0, yBase + H * 0.18);
        const col = cssColorAt(pal, band / 2, this.settings, 0.05 * k * (1 + energy * 1.5));
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, col);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, yBase);
        const STEPS = 24;
        for (let i = 0; i <= STEPS; i++) {
          const x = (i / STEPS) * W;
          const y = yBase + Math.sin(i * 0.6 + t * (0.3 + band * 0.15)) * H * 0.07;
          ctx.lineTo(x, y - H * 0.14);
        }
        for (let i = STEPS; i >= 0; i--) {
          const x = (i / STEPS) * W;
          const y = yBase + Math.sin(i * 0.6 + t * (0.3 + band * 0.15) + 1.3) * H * 0.07;
          ctx.lineTo(x, y + H * 0.14);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
