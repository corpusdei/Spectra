import { BaseVisualizer } from './BaseVisualizer.js';

/** Neon spectrum: smooth spline area with hard neon edge + floor reflection. */
export class NeonSpectrumVisualizer extends BaseVisualizer {
  static id = 'neon';
  static label = 'Neon Spectrum';
  static icon = '🌆';

  constructor(app) {
    super(app);
    this.smooth = new Float32Array(64);
  }

  draw(ctx, frame) {
    const N = 64;
    const bins = frame.bins(N);
    const wI = this.settings.get('waveIntensity');
    const [sx, sy] = this.sway(frame.time, 0.4);

    // per-bin temporal smoothing for the liquid look
    for (let i = 0; i < N; i++) {
      const target = Math.pow(bins[i], 1.15);
      const rate = target > this.smooth[i] ? 18 : 5;
      this.smooth[i] += (target - this.smooth[i]) * Math.min(1, frame.dt * rate);
    }

    const floorY = this.H * 0.72 + sy;
    const maxH = this.H * 0.5 * wI;

    const pts = [];
    for (let i = 0; i < N; i++) {
      pts.push([sx + (i / (N - 1)) * this.W, floorY - this.smooth[i] * maxH]);
    }

    const spline = (close) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < N - 1; i++) {
        const xc = (pts[i][0] + pts[i + 1][0]) / 2;
        const yc = (pts[i][1] + pts[i + 1][1]) / 2;
        ctx.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc);
      }
      ctx.lineTo(pts[N - 1][0], pts[N - 1][1]);
      if (close) {
        ctx.lineTo(this.W + sx, floorY);
        ctx.lineTo(sx, floorY);
        ctx.closePath();
      }
    };

    ctx.save();

    // area fill
    const grad = ctx.createLinearGradient(0, floorY - maxH, 0, floorY);
    grad.addColorStop(0, this.color(0.85, 0.55));
    grad.addColorStop(1, this.color(0.05, 0.06));
    ctx.fillStyle = grad;
    spline(true);
    ctx.fill();

    // neon edge
    const edge = this.color(0.6, 1);
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.5;
    ctx.shadowBlur = this.glowPx(1.2);
    ctx.shadowColor = edge;
    spline(false);
    ctx.stroke();

    // reflection below floor
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.translate(0, floorY * 2);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = grad;
    spline(true);
    ctx.fill();
    ctx.restore();

    // floor line
    ctx.strokeStyle = this.color(0.4, 0.5);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.lineTo(this.W, floorY);
    ctx.stroke();
    ctx.restore();
  }
}
