import { BaseVisualizer } from './BaseVisualizer.js';

/** Circular spectrum ring + inner waveform circle, rotates and pulses on bass. */
export class CircularVisualizer extends BaseVisualizer {
  static id = 'circular';
  static label = 'Circular';
  static icon = '◎';

  constructor(app) {
    super(app);
    this.angle = 0;
    this.pulse = 0;
  }

  draw(ctx, frame) {
    const N = 128;
    const bins = frame.bins(N);
    const wI = this.settings.get('waveIntensity');
    const mirror = this.settings.get('mirror');
    this.angle += this.settings.get('rotationSpeed') * frame.dt * 0.7;

    if (frame.beat) this.pulse = 1;
    this.pulse = Math.max(0, this.pulse - frame.dt * 3);

    const [sx, sy] = this.sway(frame.time);
    const cx = this.CX + sx, cy = this.CY + sy;
    const base = Math.min(this.W, this.H) * (0.2 + this.pulse * 0.02 + frame.bass * 0.045);
    const maxLen = Math.min(this.W, this.H) * 0.26 * wI;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.angle);
    ctx.lineCap = 'round';
    ctx.shadowBlur = this.glowPx(0.7);

    // spectrum spokes (mirrored halves when mirror on)
    const count = mirror ? N : N * 2;
    for (let i = 0; i < count; i++) {
      const bi = mirror ? (i < N ? i : count - 1 - i) : i % N;
      const v = Math.pow(bins[bi], 1.2);
      const a = (i / count) * Math.PI * 2 - Math.PI / 2;
      const len = 3 + v * maxLen;
      const col = this.color(bi / N, 0.9);
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.lineWidth = (Math.PI * 2 * base) / count * 0.55;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * base, Math.sin(a) * base);
      ctx.lineTo(Math.cos(a) * (base + len), Math.sin(a) * (base + len));
      ctx.stroke();
    }

    // inner waveform ring
    ctx.strokeStyle = this.color(0.85, 0.8);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const wsteps = 180;
    const innerR = base * 0.72;
    for (let i = 0; i <= wsteps; i++) {
      const t = i / wsteps;
      const a = t * Math.PI * 2;
      const w = frame.wave[Math.floor(t * (frame.wave.length - 1))];
      const r = innerR + w * innerR * 0.35 * wI;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // core glow disc on beat
    if (this.pulse > 0.01) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, innerR * 0.7);
      g.addColorStop(0, this.color(0.2, 0.35 * this.pulse));
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
