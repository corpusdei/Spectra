/**
 * AudioEngine — capture + analysis.
 *
 * Sources:
 *  - 'system': getDisplayMedia({audio}) — captures PC/tab audio (Chrome/Edge).
 *  - 'mic':    getUserMedia — microphone / line-in / loopback device.
 *  - 'file':   user-selected audio file, played out loud + analyzed.
 *  - 'demo':   built-in generative synth (REAL audio through the same graph).
 *
 * Every frame produces a FrameData object consumed by visualizers:
 *  { wave, bins(n), bass, mid, treble, bassLvl, midLvl, trebLvl,
 *    energy, beat, time, dt }
 * bass/mid/treble are DYNAMICS (0..1 "how much is happening"); *Lvl are raw
 * band loudness for meters. wave is -1..1. bins(n) is the vis.js-style
 * processed spectrum.
 */
export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.analyser = null;
    this.sourceNode = null;
    this.stream = null;
    this.mediaEl = null;
    this.demo = null;
    this.sourceType = null;

    this._waveU8 = new Uint8Array(2048);
    this.wave = new Float32Array(2048);

    // Analysis analyser: fixed size, (nearly) unsmoothed. The visual analyser's
    // smoothing (0.72 default) smears kick attacks flat — bands & beats read this one.
    this.fast = null;
    this._fastU8 = null;

    this.bass = 0; this.mid = 0; this.treble = 0; this.energy = 0;
    this.beat = false;
    this._dynBass = new BandDynamics();
    this._dynMid = new BandDynamics();
    this._dynTreb = new BandDynamics();
    this._fluxHist = new Float32Array(43); // ~0.7s of frames
    this._fluxIdx = 0;
    this._lastBeatAt = 0;
    this._prevBass = null; // previous low-band bins for spectral flux

    this._binCache = new Map(); // n -> Float32Array (log-resampled)

    settings.subscribe('fileVolume', (v) => {
      if (this.userGain && Number.isFinite(v)) {
        this.userGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.03);
      }
    });
    settings.subscribe('smoothing', () => {
      if (this.fast) this.fast.smoothingTimeConstant = this._fastSmoothing();
    });
  }

  get running() { return !!this.analyser; }

  async start(type, file = null) {
    await this.stop();
    // 'interactive' asks for the smallest render buffer -> crackles/dropouts under
    // canvas load. File playback doesn't need low latency; use the big safe buffer.
    const latencyHint = type === 'file' ? 'playback' : 'interactive';
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint });
    await this.ctx.resume();

    // Waveform analyser (time-domain only — all spectrum work reads `fast`)
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;

    // 4096 = 85ms window: enough low-end resolution for the power-scaled visual
    // bins, short enough that kick attacks survive for flux beat detection.
    this.fast = this.ctx.createAnalyser();
    this.fast.fftSize = 4096;
    this.fast.smoothingTimeConstant = this._fastSmoothing();
    this._fastU8 = new Uint8Array(this.fast.frequencyBinCount);
    this._fastF = new Float32Array(this.fast.frequencyBinCount);

    if (type === 'system') {
      // Video track is mandatory for getDisplayMedia; we drop it immediately.
      this.stream = await navigator.mediaDevices.getDisplayMedia({
        video: { width: 320, height: 180, frameRate: 5 },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (this.stream.getAudioTracks().length === 0) {
        this.stream.getTracks().forEach((t) => t.stop());
        throw new Error('No audio track — enable "Share audio" in the picker (tab or entire screen).');
      }
      this.stream.getVideoTracks().forEach((t) => t.stop());
      this.stream.getAudioTracks()[0].addEventListener('ended', () => this._onSourceEnded());
      this.sourceNode = this.ctx.createMediaStreamSource(this.stream);
      this._tap(this.sourceNode);
      // Not connected to destination: audio already plays on the PC.
    } else if (type === 'mic') {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      this.sourceNode = this.ctx.createMediaStreamSource(this.stream);
      this._tap(this.sourceNode);
    } else if (type === 'file') {
      this.mediaEl = new Audio(URL.createObjectURL(file));
      this.mediaEl.loop = true;
      this.sourceNode = this.ctx.createMediaElementSource(this.mediaEl);
      this._tap(this.sourceNode);
      // User volume AFTER the analysis tap: turning it down must not starve
      // the visuals. Then headroom + brickwall limiter: loud masters have peaks
      // at/over 0 dBFS; through WebAudio those hard-clip at the destination.
      this.userGain = this.ctx.createGain();
      const vol = this.settings.get('fileVolume');
      this.userGain.gain.value = Number.isFinite(vol) ? vol : 1;
      const gain = this.ctx.createGain();
      gain.gain.value = 0.85;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -2;
      limiter.knee.value = 1;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.12;
      this.sourceNode.connect(this.userGain).connect(gain).connect(limiter).connect(this.ctx.destination);
      await this.mediaEl.play();
    } else if (type === 'demo') {
      this.demo = new DemoSynth(this.ctx);
      this._tap(this.demo.out);
      this.demo.out.connect(this.ctx.destination);
      this.demo.start();
    } else {
      throw new Error(`Unknown source type: ${type}`);
    }

    this.sourceType = type;
    return type;
  }

  async stop() {
    if (this.demo) { this.demo.stop(); this.demo = null; }
    if (this.mediaEl) { this.mediaEl.pause(); URL.revokeObjectURL(this.mediaEl.src); this.mediaEl = null; }
    this.userGain = null;
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    if (this.sourceNode) { try { this.sourceNode.disconnect(); } catch {} this.sourceNode = null; }
    if (this.ctx) { try { await this.ctx.close(); } catch {} this.ctx = null; }
    this.analyser = null;
    this.fast = null;
    this.sourceType = null;
  }

  /** Connect a node to both analysers (visual + analysis). */
  _tap(node) {
    node.connect(this.analyser);
    node.connect(this.fast);
  }

  /**
   * Analysis analyser stays much snappier than the visual one: stability comes
   * from our own spatial smoothing + gravity fall (JSNation runs STC 0.03-0.1
   * and smooths itself). User slider still nudges it.
   */
  _fastSmoothing() {
    return Math.max(0, Math.min(0.6, this.settings.get('smoothing') - 0.35));
  }

  onSourceEnded = null; // callback set by main
  _onSourceEnded() { if (this.onSourceEnded) this.onSourceEnded(); }

  /* ------- file track transport ------- */
  get trackPaused() { return !!this.mediaEl && this.mediaEl.paused; }
  pauseTrack() { if (this.mediaEl) this.mediaEl.pause(); }
  resumeTrack() { if (this.mediaEl) this.mediaEl.play(); }
  stopTrack() {
    if (!this.mediaEl) return;
    this.mediaEl.pause();
    this.mediaEl.currentTime = 0;
  }
  get trackTime() { return this.mediaEl ? this.mediaEl.currentTime : 0; }
  get trackDuration() {
    const d = this.mediaEl ? this.mediaEl.duration : 0;
    return Number.isFinite(d) ? d : 0;
  }
  seekTrack(t) {
    if (this.mediaEl && Number.isFinite(this.mediaEl.duration)) {
      this.mediaEl.currentTime = Math.max(0, Math.min(this.mediaEl.duration, t));
    }
  }

  /**
   * Pull + process one frame of audio data.
   * @returns FrameData or null when not running.
   */
  frame(time, dt) {
    if (!this.analyser) return null;
    const s = this.settings;
    const sens = s.get('sensitivity');

    this.analyser.getByteTimeDomainData(this._waveU8);
    const wn = this._waveU8.length;
    for (let i = 0; i < wn; i++) {
      this.wave[i] = (this._waveU8[i] - 128) / 128;
    }

    // Bands + beats read the near-unsmoothed analysis analyser. Byte FFT data is
    // dB-compressed: with a real mix the raw band averages sit high and barely
    // move (everything looks "on"). BandDynamics re-expands them against the
    // band's own recent range, so kicks/snares pop and sustained content settles.
    this.fast.getByteFrequencyData(this._fastU8);
    const fu = this._fastU8;
    for (let i = 0; i < fu.length; i++) {
      this._fastF[i] = Math.min(1, (fu[i] / 255) * sens);
    }
    this._dt = dt;
    const hzPerBin = this.ctx.sampleRate / this.fast.fftSize;
    const bassEnd = Math.max(2, Math.round(250 / hzPerBin));
    const midEnd = Math.round(4000 / hzPerBin);
    const trebEnd = Math.min(fu.length, Math.round(16000 / hzPerBin));

    const bassLvl = Math.min(1, avgU8(fu, 1, bassEnd) * sens);
    const midLvl = Math.min(1, avgU8(fu, bassEnd, midEnd) * sens);
    const trebLvl = Math.min(1, avgU8(fu, midEnd, trebEnd) * sens);

    this.bass = Math.min(1.5, this._dynBass.update(bassLvl, dt) * s.get('bassReact'));
    this.mid = this._dynMid.update(midLvl, dt);
    this.treble = Math.min(1.5, this._dynTreb.update(trebLvl, dt) * s.get('trebleReact'));
    this.energy = Math.min(1, this.bass * 0.5 + this.mid * 0.35 + this.treble * 0.15);

    // Beat detection via spectral flux on the low band: reacts to kick
    // ATTACKS, so it still fires when a bassline keeps overall level high.
    if (!this._prevBass || this._prevBass.length !== bassEnd) {
      this._prevBass = new Float32Array(bassEnd);
    }
    let flux = 0;
    for (let i = 1; i < bassEnd; i++) {
      const v = fu[i] / 255;
      const d = v - this._prevBass[i];
      if (d > 0) flux += d;
      this._prevBass[i] = v;
    }
    flux /= Math.max(1, bassEnd - 1);

    let mean = 0;
    for (let i = 0; i < this._fluxHist.length; i++) mean += this._fluxHist[i];
    mean /= this._fluxHist.length;
    this._fluxHist[this._fluxIdx] = flux;
    this._fluxIdx = (this._fluxIdx + 1) % this._fluxHist.length;

    this.beat = false;
    if (flux > 0.012 && flux > mean * 2.2 + 0.01 && bassLvl > 0.06 && time - this._lastBeatAt > 0.25) {
      this.beat = true;
      this._lastBeatAt = time;
    }

    const self = this;
    return {
      wave: this.wave,
      bass: this.bass, mid: this.mid, treble: this.treble,
      /** raw band levels 0..1 (loudness, not dynamics) — for meters/readouts */
      bassLvl, midLvl, trebLvl,
      energy: this.energy, beat: this.beat,
      time, dt,
      /** n log-spaced bins 0..1 — what most visualizers want. */
      bins(count) { return self._bins(count); },
    };
  }

  /**
   * Resample spectrum to `count` visual bins — vis.js/Monstercat-style pipeline
   * (the analysis behind musicvid.org's JSNation/MonsterBars):
   *   1. power-scaled bin mapping over the musically active range
   *   2. head-margin attenuation (lowest bins always run hot in dB terms)
   *   3. neighbor smoothing (spatial, so we can keep temporal smoothing low)
   *   4. exponential expansion — undoes dB compression, so only real peaks
   *      stand tall instead of "everything always on"
   *   5. instant rise / gravity fall per bin
   */
  _bins(count) {
    let st = this._binCache.get(count);
    if (!st) {
      st = { raw: new Float32Array(count), tmp: new Float32Array(count), out: new Float32Array(count) };
      this._binCache.set(count, st);
    }
    const { raw, tmp, out } = st;
    const f = this._fastF;
    const n = f.length;
    const hzPerBin = this.ctx.sampleRate / this.fast.fftSize;

    // 1) 30Hz..7kHz, i^2.2 distribution (vis.js uses 2.5; 2.2 gives the vocal /
    //    lead range 300Hz-3kHz a fairer share of the bars)
    const startBin = Math.max(1, Math.round(30 / hzPerBin));
    const endBin = Math.min(n, Math.round(7000 / hzPerBin));
    const span = endBin - startBin;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const a = startBin + Math.pow(t, 2.2) * span;
      const ai = Math.floor(a);
      const bi = Math.max(ai + 1, Math.floor(startBin + Math.pow((i + 1) / count, 2.2) * span));
      let sum = 0;
      for (let j = ai; j < bi && j < n; j++) sum += f[j];
      // tilt: music rolls off ~-3dB/oct, so mids/highs sit low in the byte-dB
      // scale and the expansion below crushes them. Moderate (+40% max): enough
      // for vocals/leads to register, not enough to rival the bass columns.
      raw[i] = Math.min(1, (sum / (bi - ai)) * (1 + 0.4 * Math.pow(t, 1.2)));
    }

    // 2) head margin ramp 0.7 -> 1 (vis.js headMargin/minMarginWeight)
    const head = Math.max(2, Math.round(count * 0.12));
    for (let i = 0; i < head && i < count; i++) {
      raw[i] *= 0.7 + 0.3 * (i / head);
    }

    // 3) two [1 2 1]/4 passes
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < count; i++) {
        const l = raw[i > 0 ? i - 1 : 0];
        const r = raw[i < count - 1 ? i + 1 : count - 1];
        tmp[i] = (l + raw[i] * 2 + r) / 4;
      }
      raw.set(tmp);
    }

    // 4) exponent 4.8 at the low end tapering to 3.0 (vis.js runs 6..3). The
    //    floor of 3 matters: a kick's attack is broadband and lifts the whole
    //    dB spectrum a touch — a strong exponent keeps that bleed from making
    //    every bar jump, while genuine mid/high content still punches through.
    // 5) ~60ms attack (kills between-beat jitter; vis.js gets this from
    //    analyser smoothing 0.8) + gravity fall scaled by height.
    const dt = this._dt || 0.016;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const e = 3.0 + 1.8 * (1 - t * t);
      const v = Math.pow(raw[i], e);
      if (v > out[i]) {
        out[i] += (v - out[i]) * Math.min(1, dt * 16);
      } else {
        out[i] = Math.max(v, out[i] - (0.6 + out[i] * 2.8) * dt);
      }
    }
    return out;
  }
}

function avgU8(arr, from, to) {
  let s = 0;
  const end = Math.min(to, arr.length);
  if (end <= from) return 0;
  for (let i = from; i < end; i++) s += arr[i];
  return s / (end - from) / 255;
}

/**
 * Per-band auto-gain + transient envelope.
 * Tracks the band's recent floor (lo) and ceiling (hi) and outputs where the
 * current level sits inside that range — so a kick on top of a constant
 * bassline swings 0->1 instead of 0.62->0.78. A held constant level converges
 * lo toward it over ~6s, so sustained content settles down instead of pinning
 * the visual at max. Instant attack, ~200ms release for a punchy bounce.
 */
class BandDynamics {
  constructor() {
    this.lo = 0;
    this.hi = 0.12;
    this.out = 0;
  }

  update(level, dt) {
    // hi: rises fast (40ms), decays slow (4.5s). lo: falls fast (120ms), rises slow (6s).
    this.hi += (level - this.hi) * Math.min(1, dt / (level > this.hi ? 0.04 : 4.5));
    this.lo += (level - this.lo) * Math.min(1, dt / (level < this.lo ? 0.12 : 6));
    if (this.hi < this.lo + 0.02) this.hi = this.lo + 0.02;

    let norm = (level - this.lo) / (this.hi - this.lo);
    norm = Math.max(0, Math.min(1, norm));
    // silence gate: don't let auto-gain blow up the noise floor between songs
    norm *= Math.max(0, Math.min(1, (level - 0.02) / 0.06));

    // norm^2: dB-compressed input parks "ordinary" levels near the top of the
    // range; squaring pushes the sustain floor down while attacks still hit 1.
    // Small absolute-level term so loud sustained sections aren't fully dead.
    const target = Math.min(1, norm * norm * 0.9 + level * 0.1);
    this.out = Math.max(target, this.out * Math.exp(-dt * 5));
    return this.out;
  }
}

/* ================================================================== */

/**
 * DemoSynth — small generative track (kick, bass line, arp, hats).
 * Real oscillators/noise through the analyser: genuine FFT data,
 * useful when no system-capture permission is available.
 */
class DemoSynth {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain(); // engine wires out -> analysers + destination
    this.out.gain.value = 0.5;

    this._noise = this._makeNoiseBuffer();
    this._step = 0;
    this._timer = null;
    this._nextTime = 0;
    // A minor: A C E G + passing tones
    this.bassNotes = [55, 55, 41.2, 49];          // A1 A1 E1 G1
    this.arpNotes = [220, 261.6, 329.6, 392, 440, 392, 329.6, 261.6];
  }

  start() {
    this._nextTime = this.ctx.currentTime + 0.05;
    this._timer = setInterval(() => this._schedule(), 60);
  }

  stop() { clearInterval(this._timer); }

  _schedule() {
    const STEP = 0.14; // 16th note ≈ 107 bpm
    while (this._nextTime < this.ctx.currentTime + 0.25) {
      this._playStep(this._step, this._nextTime);
      this._step = (this._step + 1) % 64;
      this._nextTime += STEP;
    }
  }

  _playStep(step, t) {
    const bar = Math.floor(step / 16);
    if (step % 4 === 0) this._kick(t);
    if (step % 8 === 4) this._snare(t);
    if (step % 2 === 1) this._hat(t, step % 8 === 7 ? 0.5 : 0.18);
    if (step % 4 === 0) this._bass(t, this.bassNotes[(step / 4) % 4 | 0], 0.5);
    if (bar >= 1) this._arp(t, this.arpNotes[step % 8] * (bar === 3 ? 2 : 1));
  }

  _kick(t) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.11);
    g.gain.setValueAtTime(1.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.26);
  }

  _snare(t) {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    src.buffer = this._noise;
    f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.9;
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(f).connect(g).connect(this.out);
    src.start(t); src.stop(t + 0.18);
  }

  _hat(t, vol) {
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    src.buffer = this._noise;
    f.type = 'highpass'; f.frequency.value = 8000;
    g.gain.setValueAtTime(vol * 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(f).connect(g).connect(this.out);
    src.start(t); src.stop(t + 0.06);
  }

  _bass(t, freq, dur) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(220, t + dur);
    g.gain.setValueAtTime(0.4, t);
    g.gain.setValueAtTime(0.4, t + dur - 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f).connect(g).connect(this.out);
    o.start(t); o.stop(t + dur + 0.02);
  }

  _arp(t, freq) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    o.connect(g).connect(this.out);
    o.start(t); o.stop(t + 0.14);
  }

  _makeNoiseBuffer() {
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
}
