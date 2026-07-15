import { BaseVisualizer } from './BaseVisualizer.js';

/** Classic FFT frequency bars with peak caps and optional mirror. */
export class BarsVisualizer extends BaseVisualizer {
  static id = 'bars';
  static label = 'FFT Bars';
  static icon = '▮▮';

  constructor(app) {
    super(app);
    this.peaks = new Float32Array(128);
  }

  draw(ctx, frame) {
    const N = 96;
    const bins = frame.bins(N);
    const mirror = this.settings.get('mirror');
    const wI = this.settings.get('waveIntensity');
    const [sx, sy] = this.sway(frame.time);

    const gap = 2;
    const bw = (this.W - gap * (N + 1)) / N;
    const baseY = mirror ? this.H * 0.5 : this.H * 0.92;
    const maxH = mirror ? this.H * 0.42 : this.H * 0.8;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.shadowBlur = this.glowPx();

    for (let i = 0; i < N; i++) {
      const v = Math.pow(bins[i], 1.25) * wI;
      const h = Math.max(2, v * maxH);
      const x = gap + i * (bw + gap);
      const col = this.color(i / N, 0.95);
      ctx.shadowColor = col;
      ctx.fillStyle = col;

      if (mirror) {
        ctx.fillRect(x, baseY - h, bw, h);
        ctx.globalAlpha = 0.45;
        ctx.fillRect(x, baseY, bw, h * 0.75);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillRect(x, baseY - h, bw, h);
      }

      // peak caps: fall slowly
      if (v > this.peaks[i]) this.peaks[i] = v;
      else this.peaks[i] = Math.max(0, this.peaks[i] - frame.dt * 0.55);
      const ph = this.peaks[i] * maxH;
      ctx.fillStyle = this.color(i / N, 1);
      ctx.fillRect(x, baseY - ph - 4, bw, 2.5);
    }
    ctx.restore();
  }
}
