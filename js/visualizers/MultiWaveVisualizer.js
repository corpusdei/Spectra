import { BaseVisualizer } from './BaseVisualizer.js';

/** Several stacked waves, each driven by a different frequency band. */
export class MultiWaveVisualizer extends BaseVisualizer {
  static id = 'multiwave';
  static label = 'Multi Wave';
  static icon = '〰';

  draw(ctx, frame) {
    const LAYERS = 5;
    const bins = frame.bins(LAYERS);
    const wI = this.settings.get('waveIntensity');
    const rot = this.settings.get('rotationSpeed');
    const [sx, sy] = this.sway(frame.time);
    const cy = this.H / 2 + sy;

    ctx.save();
    ctx.translate(sx, 0);
    ctx.lineCap = 'round';
    ctx.shadowBlur = this.glowPx(0.8);

    for (let L = 0; L < LAYERS; L++) {
      const band = bins[L];
      const amp = (this.H * 0.06 + band * this.H * 0.22) * wI;
      const speed = (0.6 + L * 0.35) * (1 + Math.abs(rot));
      const phase = frame.time * speed * Math.sign(rot || 1) + L * 1.7;
      const freqMul = 1.5 + L * 0.8;
      const col = this.color(L / (LAYERS - 1), 0.85 - L * 0.08);

      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.lineWidth = 3.2 - L * 0.4;
      ctx.beginPath();

      const STEPS = 140;
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const x = t * this.W;
        // window: taper at edges so waves pinch like a signal envelope
        const win = Math.sin(t * Math.PI);
        // mix two sines + waveform sample for organic movement
        const wsample = frame.wave[Math.floor(t * (frame.wave.length - 1))];
        const y = cy
          + Math.sin(t * Math.PI * 2 * freqMul + phase) * amp * win
          + Math.sin(t * Math.PI * 2 * (freqMul * 1.7) - phase * 1.3) * amp * 0.35 * win
          + wsample * amp * 0.5 * win;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
}
