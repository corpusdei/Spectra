import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * 3D audio landscape: perspective-projected terrain where each row is a past
 * spectrum frame scrolling away from the camera (spectrogram mountains).
 */
export class LandscapeVisualizer extends BaseVisualizer {
  static id = 'landscape';
  static label = '3D Landscape';
  static icon = '⛰';

  constructor(app) {
    super(app);
    this.ROWS = 46;
    this.COLS = 56;
    this.history = [];
    this.scroll = 0;
  }

  onActivate() { this.history.length = 0; this.scroll = 0; }

  draw(ctx, frame) {
    const wI = this.settings.get('waveIntensity');
    const speed = this.settings.get('particleSpeed');
    const [sxw, syw] = this.sway(frame.time, 0.8);

    // push new rows on a fixed cadence tied to speed
    this.scroll += frame.dt * (3.5 + frame.energy * 3) * speed;
    while (this.scroll >= 1) {
      this.scroll -= 1;
      this.history.unshift(Float32Array.from(frame.bins(this.COLS)));
      if (this.history.length > this.ROWS) this.history.pop();
    }
    if (this.history.length < 2) return;

    const horizon = this.H * 0.36 + syw;
    const camX = this.CX + sxw * 2;
    const peakH = this.H * 0.34 * wI;
    const lerp = (a, b, t) => a + (b - a) * t;

    ctx.save();
    ctx.lineJoin = 'round';

    // sun/moon at the horizon first, pulses with bass
    const sunR = Math.min(this.W, this.H) * (0.09 + frame.bass * 0.04);
    const g = ctx.createRadialGradient(camX, horizon, 0, camX, horizon, sunR * 2.2);
    g.addColorStop(0, this.color(0.95, 0.55));
    g.addColorStop(0.45, this.color(0.8, 0.18));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(camX - sunR * 2.5, horizon - sunR * 2.5, sunR * 5, sunR * 5);

    // far -> near so near rows overdraw far ones
    for (let r = this.history.length - 1; r >= 0; r--) {
      const row = this.history[r];
      const zt = (r + this.scroll) / this.ROWS;          // 0 near .. 1 far
      const near = Math.pow(1 - zt, 2.1);                // 0 far .. 1 near
      const y = lerp(horizon, this.H * 1.04, near);
      const rowW = lerp(this.W * 0.42, this.W * 1.35, near);
      const fade = Math.pow(1 - zt, 1.1);

      const col = this.color(0.25 + (1 - zt) * 0.55, 0.9 * fade);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(0.6, 2.4 * (1 - zt));
      ctx.shadowBlur = r < 3 ? this.glowPx(0.35) : 0;
      ctx.shadowColor = col;

      ctx.beginPath();
      for (let c = 0; c < this.COLS; c++) {
        // mirror spectrum: bass in the middle, treble at edges
        const half = this.COLS / 2;
        const bi = Math.floor(Math.abs(c - half) / half * (this.COLS - 1));
        const v = row[bi];
        // valley down the middle so it reads as a canyon flythrough
        const ridge = 0.35 + 0.65 * Math.min(1, Math.abs(c - half) / half + 0.15);
        const x = camX - rowW / 2 + (c / (this.COLS - 1)) * rowW;
        const py = y - Math.pow(v, 1.35) * peakH * (0.2 + near * 1.0) * ridge;
        c === 0 ? ctx.moveTo(x, py) : ctx.lineTo(x, py);
      }
      ctx.stroke();

      // faint fill beneath nearest rows to occlude lines behind ridges
      if (r < 5) {
        ctx.globalAlpha = 0.03 * (5 - r);
        ctx.lineTo(camX + rowW / 2, this.H + 8);
        ctx.lineTo(camX - rowW / 2, this.H + 8);
        ctx.closePath();
        ctx.fillStyle = '#07080c';
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }
}
