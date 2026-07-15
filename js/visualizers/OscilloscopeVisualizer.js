import { BaseVisualizer } from './BaseVisualizer.js';

/** Oscilloscope: raw time-domain waveform, phosphor-green style grid, trigger-stabilized. */
export class OscilloscopeVisualizer extends BaseVisualizer {
  static id = 'scope';
  static label = 'Oscilloscope';
  static icon = '📈';

  draw(ctx, frame) {
    const wI = this.settings.get('waveIntensity');
    const [sx, sy] = this.sway(frame.time, 0.3);
    const cy = this.H / 2 + sy;

    // grid
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 200, 160, 0.07)';
    ctx.lineWidth = 1;
    const gs = Math.max(36, this.W / 24);
    ctx.beginPath();
    for (let x = 0; x < this.W; x += gs) { ctx.moveTo(x, 0); ctx.lineTo(x, this.H); }
    for (let y = 0; y < this.H; y += gs) { ctx.moveTo(0, y); ctx.lineTo(this.W, y); }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 200, 160, 0.18)';
    ctx.beginPath();
    ctx.moveTo(0, cy); ctx.lineTo(this.W, cy);
    ctx.moveTo(this.W / 2 + sx, 0); ctx.lineTo(this.W / 2 + sx, this.H);
    ctx.stroke();

    // trigger: find rising zero crossing in first half for a stable trace
    const wave = frame.wave;
    let trig = 0;
    for (let i = 1; i < wave.length / 2; i++) {
      if (wave[i - 1] < 0 && wave[i] >= 0) { trig = i; break; }
    }

    const span = Math.floor(wave.length / 2);
    const amp = this.H * 0.3 * wI;

    // main trace + echo trace
    for (const [width, alpha, off] of [[4.5, 0.22, 3], [2, 1, 0]]) {
      const col = this.color(0.55, alpha);
      ctx.strokeStyle = col;
      ctx.lineWidth = width;
      ctx.shadowBlur = off === 0 ? this.glowPx() : 0;
      ctx.shadowColor = col;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < span; i++) {
        const x = (i / span) * this.W;
        const y = cy - wave[trig + i] * amp + off;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // corner readouts — honest measurements: true waveform RMS + raw band levels
    let sq = 0;
    for (let i = 0; i < wave.length; i++) sq += wave[i] * wave[i];
    const rms = Math.sqrt(sq / wave.length);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(160, 230, 190, 0.5)';
    ctx.font = '11px Consolas, monospace';
    ctx.fillText(`RMS ${(rms * 100).toFixed(0).padStart(3)}%`, 14, this.H - 34);
    ctx.fillText(`BASS ${(frame.bassLvl * 100).toFixed(0).padStart(3)}%  TREB ${(frame.trebLvl * 100).toFixed(0).padStart(3)}%`, 14, this.H - 18);
    ctx.restore();
  }
}
