import { BaseVisualizer } from './BaseVisualizer.js';

/**
 * JSNation-style visualizer (ported look from musicvid.org's JSNation item):
 * a center emblem ringed by a smooth mirrored spectrum blob, echoed by ghost
 * layers drawn from delayed spectrum frames — older, smoother, dimmer.
 * Emblem radius bounces via musicvid's soft-knee multiplier curve.
 */

// Back-to-front: bigger delay + smoothing margin + exponent = softer, laggier
// ghost (musicvid: delays 0..7, smoothMargins [0,2,2,3,3,3,5,5], exp 1..1.52).
const LAYERS = [
  { delay: 7, margin: 5, exp: 1.52, colT: 0.95, alpha: 0.45 },
  { delay: 5, margin: 3, exp: 1.36, colT: 0.80, alpha: 0.55 },
  { delay: 4, margin: 3, exp: 1.33, colT: 0.65, alpha: 0.60 },
  { delay: 3, margin: 3, exp: 1.30, colT: 0.50, alpha: 0.70 },
  { delay: 2, margin: 2, exp: 1.14, colT: 0.35, alpha: 0.80 },
  { delay: 1, margin: 2, exp: 1.12, colT: 0.20, alpha: 0.90 },
  { delay: 0, margin: 0, exp: 1.00, colT: 0.08, alpha: 1.00 },
];

const N = 40; // spectrum points per half (musicvid spectrumSize = 40)

export class JsNationVisualizer extends BaseVisualizer {
  static id = 'jsnation';
  static label = 'JS Nation';
  static icon = '💠';

  constructor(app) {
    super(app);
    this.cache = [];        // recent bins frames for ghost delays
    this.rot = 0;
    this.flash = 0;
    this._sm = new Float32Array(N);
    this._pts = new Float32Array(N * 4); // 2N points x,y
  }

  draw(ctx, frame) {
    const wI = this.settings.get('waveIntensity');
    const bins = frame.bins(N);
    this.cache.push(Float32Array.from(bins));
    if (this.cache.length > 8) this.cache.shift();

    this.rot += this.settings.get('rotationSpeed') * frame.dt * 0.3;
    if (frame.beat) this.flash = 1;
    this.flash = Math.max(0, this.flash - frame.dt * 4);

    // soft-knee multiplier (musicvid: (1/(T-1))*(-x^T + T*x), T = 1.2):
    // fast rise from silence, saturates instead of slamming a cap
    let avgV = 0;
    for (let i = 0; i < N; i++) avgV += bins[i];
    avgV /= N;
    const mult = 5 * (1.2 * avgV - Math.pow(avgV, 1.2));

    const unit = Math.min(this.W, this.H);
    const R = unit * 0.15 * (1 + mult * 0.4 * wI);
    const height = unit * 0.30 * wI;

    const [sx, sy] = this.sway(frame.time, 0.5);
    ctx.save();
    ctx.translate(this.CX + sx, this.CY + sy);
    ctx.rotate(this.rot);
    ctx.lineJoin = 'round';

    // ghost layers back to front; drop the deepest ones under adaptive quality
    const skip = this.app.quality < 0.7 ? 2 : this.app.quality < 0.9 ? 1 : 0;
    for (let li = skip; li < LAYERS.length; li++) {
      const L = LAYERS[li];
      const spec = this.cache[Math.max(0, this.cache.length - 1 - L.delay)];
      this._smooth(spec, L.margin);
      this._makePoints(R, height, L.exp);
      const front = li === LAYERS.length - 1;
      const col = this.color(L.colT, L.alpha);
      ctx.fillStyle = col;
      ctx.strokeStyle = col;
      ctx.shadowBlur = front ? this.glowPx(0.8) : 0;
      ctx.shadowColor = col;
      ctx.lineWidth = 2;
      this._tracePath(ctx);
      ctx.fill();
      ctx.stroke();
    }

    // emblem: dark disc + palette ring + beat-flash core glow
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#07080c';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.92, 0, Math.PI * 2);
    ctx.fill();

    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.9);
    g.addColorStop(0, this.color(0.15, 0.25 + this.flash * 0.45));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = this.color(0.5, 0.9);
    ctx.shadowBlur = this.glowPx(0.5);
    ctx.shadowColor = ctx.strokeStyle;
    ctx.lineWidth = 2.5 + this.flash * 2;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.92, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /** Weighted neighbor smoothing into this._sm (musicvid smooth()). */
  _smooth(points, margin) {
    if (margin === 0) { this._sm.set(points); return; }
    for (let i = 0; i < N; i++) {
      let sum = 0, denom = 0;
      for (let j = 0; j <= margin; j++) {
        if (i - j < 0 || i + j > N - 1) break;
        sum += points[i - j] + points[i + j];
        denom += (margin - j + 1) * 2;
      }
      this._sm[i] = denom > 0 ? sum / denom : points[i];
    }
  }

  /** Mirrored full-circle points: right half top->bottom, left half mirrored. */
  _makePoints(R, height, exp) {
    const p = this._pts;
    for (let k = 0; k < N * 2; k++) {
      const i = k < N ? k : N * 2 - 1 - k;         // mirror index
      const ang = -Math.PI / 2 + (Math.PI * 2 * (k + 0.5)) / (N * 2);
      const r = R + Math.pow(this._sm[i], exp) * height;
      p[k * 2] = Math.cos(ang) * r;
      p[k * 2 + 1] = Math.sin(ang) * r;
    }
  }

  /** Smooth closed curve through points via midpoint quadratics. */
  _tracePath(ctx) {
    const p = this._pts;
    const M = N * 2;
    ctx.beginPath();
    const mx = (p[(M - 1) * 2] + p[0]) / 2;
    const my = (p[(M - 1) * 2 + 1] + p[1]) / 2;
    ctx.moveTo(mx, my);
    for (let k = 0; k < M; k++) {
      const nk = (k + 1) % M;
      const midX = (p[k * 2] + p[nk * 2]) / 2;
      const midY = (p[k * 2 + 1] + p[nk * 2 + 1]) / 2;
      ctx.quadraticCurveTo(p[k * 2], p[k * 2 + 1], midX, midY);
    }
    ctx.closePath();
  }
}
