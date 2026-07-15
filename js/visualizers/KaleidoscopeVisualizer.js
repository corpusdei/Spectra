import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * Kaleidoscope: one audio-drawn wedge mirrored N times around the center.
 * The wedge is rendered once to an offscreen canvas per frame, then blitted
 * 8 times — ~8x cheaper than stroking every wedge with glow.
 */
export class KaleidoscopeVisualizer extends BaseVisualizer {
  static id = 'kaleido';
  static label = 'Kaleidoscope';
  static icon = '❋';

  constructor(app) {
    super(app);
    this.angle = 0;
    this.off = document.createElement('canvas');
    this.offCtx = this.off.getContext('2d');
  }

  draw(ctx, frame) {
    const WEDGES = 8;
    const N = 40;
    const bins = frame.bins(N);
    const wI = this.settings.get('waveIntensity');
    this.angle += this.settings.get('rotationSpeed') * frame.dt * 0.5;

    const [sx, sy] = this.sway(frame.time, 0.5);
    const cx = this.CX + sx, cy = this.CY + sy;
    const maxR = Math.hypot(this.W, this.H) * 0.55;

    // ---- render one wedge offscreen (origin at left-center, wedge along +x)
    const size = Math.ceil(maxR * 1.25);
    if (this.off.width !== size || this.off.height !== size) {
      this.off.width = size;
      this.off.height = size;
    }
    const o = this.offCtx;
    o.clearRect(0, 0, size, size);
    o.save();
    o.translate(0, size / 2);
    o.lineCap = 'round';
    o.shadowBlur = this.glowPx(0.5);

    for (let i = 0; i < N; i++) {
      const v = bins[i];
      if (v < 0.03) continue;
      const r = 20 + (i / N) * maxR;
      const span = (Math.PI / WEDGES) * (0.15 + v * 0.85 * wI);
      const col = this.color(i / N, 0.12 + v * 0.55);
      o.strokeStyle = col;
      o.shadowColor = col;
      o.lineWidth = 2 + v * 9;
      o.beginPath();
      o.arc(0, 0, r, -span / 2, span / 2);
      o.stroke();

      // radial spark on strong bins
      if (v > 0.55) {
        o.lineWidth = 1.5;
        o.globalAlpha = (v - 0.55) * 1.6;
        o.beginPath();
        o.moveTo(r * 0.92, 0);
        o.lineTo(r * (1 + v * 0.18), 0);
        o.stroke();
        o.globalAlpha = 1;
      }
    }
    o.restore();

    // ---- blit the wedge around the center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.angle);
    ctx.globalCompositeOperation = 'lighter';
    for (let w = 0; w < WEDGES; w++) {
      ctx.save();
      ctx.rotate((w / WEDGES) * Math.PI * 2);
      if (w % 2 === 1) ctx.scale(1, -1); // mirror alternate wedges
      ctx.drawImage(this.off, 0, -size / 2);
      ctx.restore();
    }

    // beat: center bloom
    if (frame.beat) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, maxR * 0.28);
      g.addColorStop(0, this.color(0.5, 0.5));
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
