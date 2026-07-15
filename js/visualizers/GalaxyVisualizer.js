import { BaseVisualizer } from './BaseVisualizer.js';
import { glowSprite, bucket } from '../render/sprites.js';

/**
 * Galaxy: spiral of stars orbiting the center. Star radius/brightness driven
 * by its spectrum band; bass swells the core, beats spin up the arms.
 */
export class GalaxyVisualizer extends BaseVisualizer {
  static id = 'galaxy';
  static label = 'Galaxy';
  static icon = '🌀';

  constructor(app) {
    super(app);
    this.stars = [];
    this.spin = 0;
    this.spinVel = 0;
  }

  onActivate() { this.stars.length = 0; }

  _spawn(i, n) {
    const arm = i % 3;
    const t = i / n;
    return {
      dist: 0.05 + Math.pow(t, 0.8) * 0.95,     // 0..1 of max radius
      baseA: arm * ((Math.PI * 2) / 3) + t * 4.4, // spiral twist
      band: t,
      seed: Math.random() * 10,
      size: 0.5 + Math.random(),
    };
  }

  draw(ctx, frame) {
    const s = this.settings;
    const want = Math.round(Math.max(150, s.get('particleCount')) * this.app.quality);
    const psize = s.get('particleSize');
    const N = 48;
    const bins = frame.bins(N);

    while (this.stars.length < want) this.stars.push(this._spawn(this.stars.length, want));
    if (this.stars.length > want) this.stars.length = want;

    // rotation: base speed + beat impulses, damped
    if (frame.beat) this.spinVel += 0.55 * Math.sign(s.get('rotationSpeed') || 1);
    this.spinVel *= 1 - Math.min(1, frame.dt * 1.6);
    this.spin += (s.get('rotationSpeed') * 0.35 + this.spinVel) * frame.dt;

    const [sx, sy] = this.sway(frame.time);
    const cx = this.CX + sx, cy = this.CY + sy;
    const maxR = Math.min(this.W, this.H) * 0.46;
    const breathe = 1 + frame.bass * 0.16 * s.get('waveIntensity');

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = 2.4 + this.settings.get('glow') * 3;

    for (const st of this.stars) {
      const v = bins[Math.floor(st.band * (N - 1))];
      const a = st.baseA + this.spin * (1.6 - st.dist);   // inner stars spin faster
      const wobble = Math.sin(frame.time * 1.3 + st.seed) * 0.03;
      const r = (st.dist + wobble) * maxR * breathe;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.62;              // elliptic tilt

      const sz = Math.max(0.3, psize * st.size * (0.3 + v * 1.7));
      const [cr, cg, cb] = this.rgb(bucket(st.band));
      ctx.globalAlpha = 0.2 + v * 0.8;
      const d = sz * halo;
      ctx.drawImage(glowSprite(cr, cg, cb), x - d / 2, y - d / 2, d, d);
    }
    ctx.globalAlpha = 1;

    // core
    const coreR = maxR * (0.08 + frame.bass * 0.1);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR * 2.6);
    g.addColorStop(0, this.color(0.05, 0.85));
    g.addColorStop(0.4, this.color(0.3, 0.25));
    g.addColorStop(1, 'transparent');
    ctx.shadowBlur = 0;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
