import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * DNA helix: two intertwined strands crossing the screen; rung length and
 * node size react to per-position spectrum bands, helix twists with rotation.
 */
export class DnaVisualizer extends BaseVisualizer {
  static id = 'dna';
  static label = 'DNA Helix';
  static icon = '🧬';

  constructor(app) {
    super(app);
    this.twist = 0;
  }

  draw(ctx, frame) {
    const N = 56;
    const bins = frame.bins(N);
    const wI = this.settings.get('waveIntensity');
    this.twist += (0.8 + Math.abs(this.settings.get('rotationSpeed')) * 2.2)
                  * Math.sign(this.settings.get('rotationSpeed') || 1) * frame.dt;

    const [sx, sy] = this.sway(frame.time, 0.6);
    const cy = this.CY + sy;
    const amp = this.H * (0.12 + frame.bass * 0.1) * wI;
    const nodeBase = 2 + this.settings.get('particleSize');

    ctx.save();
    ctx.translate(sx, 0);
    ctx.lineCap = 'round';
    const glow = this.glowPx(0.6);

    const strand = (phase, colT) => {
      const col = this.color(colT, 0.9);
      ctx.strokeStyle = col;
      ctx.shadowBlur = glow;
      ctx.shadowColor = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const x = t * this.W;
        const y = cy + Math.sin(t * Math.PI * 3.5 + this.twist + phase) * amp;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    // rungs + nodes first (behind strands)
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const v = bins[i];
      const x = t * this.W;
      const a = t * Math.PI * 3.5 + this.twist;
      const y1 = cy + Math.sin(a) * amp;
      const y2 = cy + Math.sin(a + Math.PI) * amp;
      const depth = Math.cos(a);                 // -1..1 fake z for shading

      const col = this.color(i / N, 0.15 + v * 0.7);
      ctx.strokeStyle = col;
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1 + v * 5 * wI;
      ctx.beginPath();
      ctx.moveTo(x, y1);
      ctx.lineTo(x, y2);
      ctx.stroke();

      // nodes: bigger when band loud, shaded by depth
      for (const [y, d] of [[y1, depth], [y2, -depth]]) {
        const r = nodeBase * (0.4 + v * 1.4) * (0.7 + 0.3 * d);
        ctx.fillStyle = this.color(i / N, 0.35 + v * 0.6 * (0.6 + 0.4 * d));
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    strand(0, 0.15);
    strand(Math.PI, 0.8);
    ctx.restore();
  }
}
