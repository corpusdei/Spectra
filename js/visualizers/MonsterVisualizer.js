import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * Monstercat-style visualizer (look of caseif/vis.js — the analysis behind it
 * is already our bins() pipeline): clean flat bars growing up from a baseline,
 * soft drop shadow instead of neon glow, and a field of slowly rising square
 * particles behind them whose speed/size ride the music (vis.js velMult^exp).
 */
export class MonsterVisualizer extends BaseVisualizer {
  static id = 'monster';
  static label = 'Monstercat';
  static icon = '⬛';

  constructor(app) {
    super(app);
    this.particles = [];
  }

  onActivate() { this.particles.length = 0; }

  draw(ctx, frame) {
    const s = this.settings;
    const wI = s.get('waveIntensity');
    const N = 48;
    const bins = frame.bins(N);

    this._drawParticles(ctx, frame);

    // bars: centered row, baseline ~62% down, growing up only (Monstercat)
    const x0 = this.W * 0.12;
    const span = this.W * 0.76;
    const baseY = this.H * 0.62;
    const slot = span / N;
    const barW = slot * 0.72;
    const maxH = this.H * 0.42 * wI;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 4;
    for (let i = 0; i < N; i++) {
      const h = Math.max(2, bins[i] * maxH);
      // subtle palette sweep across the row; flat fill, no neon
      ctx.fillStyle = this.color(0.08 + (i / N) * 0.3, 0.95);
      ctx.fillRect(x0 + i * slot, baseY - h, barW, h);
    }
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  _drawParticles(ctx, frame) {
    const s = this.settings;
    const want = Math.round(s.get('particleCount') * 0.12) + 16; // sparse field
    const sizeMul = s.get('particleSize');
    const speed = s.get('particleSpeed');

    while (this.particles.length < want) this.particles.push(this._spawn(true));
    if (this.particles.length > want) this.particles.length = want;

    // vis.js updateParticleAttributes: velocity multiplier from audio, exponent
    const velMult = 0.25 + Math.pow(frame.energy, 1.5) * 2.6;
    const kick = frame.beat ? 1.6 : 1;

    for (const p of this.particles) {
      p.y -= p.v * velMult * kick * speed * frame.dt * 60;
      p.x += Math.sin(frame.time * p.wf + p.seed) * 0.35;
      p.rot += p.vr * frame.dt * (1 + frame.energy);
      if (p.y < -12) Object.assign(p, this._spawn(false));

      const sz = p.size * sizeMul * (0.7 + frame.energy * 0.7);
      ctx.save();
      ctx.globalAlpha = p.alpha * (0.5 + frame.energy * 0.5);
      ctx.fillStyle = this.color(p.colT, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
  }

  _spawn(anywhere) {
    return {
      x: Math.random() * this.W,
      y: anywhere ? Math.random() * this.H : this.H + 12,
      v: 0.4 + Math.random() * 1.2,
      size: 1.5 + Math.random() * 2.5,
      alpha: 0.15 + Math.random() * 0.35,
      colT: Math.random() * 0.5,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 1.5,
      wf: 0.4 + Math.random() * 0.8,
      seed: Math.random() * 10,
    };
  }
}
