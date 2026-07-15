import { Settings } from './config/Settings.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { PerfMonitor } from './perf/PerfMonitor.js';
import { PresetManager } from './presets/PresetManager.js';
import { ControlPanel } from './ui/ControlPanel.js';
import { Background } from './render/Background.js';
import { VISUALIZERS, getVisualizerById } from './visualizers/index.js';

const SOURCE_LABELS = { system: '🖥️ System audio', mic: '🎤 Microphone', file: '🎵 Audio file', demo: '🎹 Demo synth' };

class App {
  constructor() {
    this.settings = new Settings();
    this.audio = new AudioEngine(this.settings);
    this.perf = new PerfMonitor(this.settings);
    this.presets = new PresetManager(this.settings);

    this.canvas = document.getElementById('viz-canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.width = 0;
    this.height = 0;
    this.quality = 1;

    this.background = new Background(this);
    this.visualizers = new Map(); // id -> instance (lazy)
    this.active = null;
    this.beatFlash = 0;
    this._lastT = 0;
    this._shakeAmp = 0;
    this._shakeX = 0;
    this._shakeY = 0;

    this._resize();
    window.addEventListener('resize', () => this._resize());

    this.settings.subscribe('mode', (id) => this._setMode(id));
    this._setMode(this.settings.get('mode'));

    this.panel = new ControlPanel(document.getElementById('control-panel'), this.settings, this.presets, this);
    this._wireStartOverlay();
    this._wireHud();
    this._wireKeys();

    requestAnimationFrame((t) => this._loop(t));
  }

  /* ---------------- canvas / modes ---------------- */

  _resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.fillStyle = '#07080c';
    this.ctx.fillRect(0, 0, this.width, this.height);
    for (const v of this.visualizers.values()) v.onResize();
  }

  _setMode(id) {
    const Cls = getVisualizerById(id);
    if (!this.visualizers.has(Cls.id)) this.visualizers.set(Cls.id, new Cls(this));
    this.active = this.visualizers.get(Cls.id);
    this.active.onActivate();
    // hard clear so previous mode's trails don't linger
    this.ctx.fillStyle = '#07080c';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  /* ---------------- main loop ---------------- */

  _loop(tMs) {
    requestAnimationFrame((t) => this._loop(t));
    const time = tMs / 1000;
    let dt = time - (this._lastT || time);
    this._lastT = time;
    dt = Math.min(dt, 0.05); // clamp after tab-switch stalls

    const fpsChanged = this.perf.tick(dt);
    this.quality = this.perf.quality;
    if (fpsChanged) this._updateHudFps();

    const frame = this.audio.frame(time, dt);
    const ctx = this.ctx;

    // trail clear: blur setting -> persistence
    const blur = this.settings.get('blur');
    const clearAlpha = 1 - Math.min(0.94, blur * 0.94);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(7, 8, 12, ${clearAlpha})`;
    ctx.fillRect(0, 0, this.width, this.height);

    this.background.draw(ctx, frame);

    if (frame && this.active) {
      this._updateShake(frame, dt);
      ctx.save();
      ctx.translate(this._shakeX, this._shakeY);
      this.active.draw(ctx, frame);
      ctx.restore();

      // beat flash overlay
      if (frame.beat && this.settings.get('beatFlash')) this.beatFlash = 0.16;
      if (this.beatFlash > 0.002) {
        ctx.fillStyle = `rgba(255,255,255,${this.beatFlash * 0.5})`;
        ctx.fillRect(0, 0, this.width, this.height);
        this.beatFlash *= Math.pow(0.0001, dt); // fast decay
      }

      this._updateHudLevel(frame);
    } else if (!frame) {
      // idle: subtle breathing dot so the screen isn't dead before start
      const r = 3 + Math.sin(time * 2) * 1.5;
      ctx.fillStyle = 'rgba(108, 92, 231, 0.5)';
      ctx.beginPath();
      ctx.arc(this.width / 2, this.height / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Bass camera shake (musicvid JSNation's shake(), applied globally):
   * beats kick a decaying amplitude, heavy sustained bass keeps a rumble,
   * per-frame random offset inside that amplitude. Background stays still
   * (drawn before the translate) for a slight parallax feel.
   */
  _updateShake(frame, dt) {
    const c = this.settings.get('cameraMovement');
    let amp = this._shakeAmp * Math.exp(-dt * 6.5);
    if (c > 0.01) {
      if (frame.beat) amp = Math.max(amp, (3 + frame.bass * 8) * c);
      amp = Math.max(amp, Math.max(0, frame.bass - 0.7) * 8 * c);
    }
    this._shakeAmp = amp;
    if (amp > 0.05) {
      this._shakeX = (Math.random() - 0.5) * 2 * amp;
      this._shakeY = (Math.random() - 0.5) * 2 * amp;
    } else {
      this._shakeX = 0;
      this._shakeY = 0;
    }
  }

  /* ---------------- audio source UI ---------------- */

  async _startSource(type, file) {
    const errEl = document.getElementById('start-error');
    errEl.classList.add('hidden');
    try {
      await this.audio.start(type, file);
      document.getElementById('start-overlay').classList.add('fade-out');
      document.getElementById('hud').classList.toggle('hidden', !this.settings.get('showFps'));
      document.getElementById('control-panel').classList.remove('hidden');
      document.getElementById('panel-toggle').classList.remove('hidden');
      document.getElementById('hud-source').textContent = SOURCE_LABELS[type];
      document.getElementById('hud-transport').classList.toggle('hidden', type !== 'file');
      document.getElementById('btn-track-play').textContent = '⏸';
      if (window.innerWidth < 900) document.getElementById('control-panel').classList.add('collapsed');
    } catch (e) {
      errEl.textContent = e.message || String(e);
      errEl.classList.remove('hidden');
      document.getElementById('start-overlay').classList.remove('fade-out');
    }
  }

  _showOverlay() {
    this.audio.stop();
    document.getElementById('start-overlay').classList.remove('fade-out');
  }

  _wireStartOverlay() {
    document.getElementById('btn-start-system').addEventListener('click', () => this._startSource('system'));
    document.getElementById('btn-start-mic').addEventListener('click', () => this._startSource('mic'));
    document.getElementById('btn-start-demo').addEventListener('click', () => this._startSource('demo'));
    const fileInput = document.getElementById('file-input');
    document.getElementById('btn-start-file').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      if (fileInput.files[0]) this._startSource('file', fileInput.files[0]);
      fileInput.value = '';
    });
    this.audio.onSourceEnded = () => this._showOverlay();
  }

  _wireHud() {
    document.getElementById('btn-change-source').addEventListener('click', () => this._showOverlay());

    // file track transport
    const playBtn = document.getElementById('btn-track-play');
    playBtn.addEventListener('click', () => {
      if (this.audio.trackPaused) { this.audio.resumeTrack(); playBtn.textContent = '⏸'; }
      else { this.audio.pauseTrack(); playBtn.textContent = '▶'; }
    });
    document.getElementById('btn-track-stop').addEventListener('click', () => {
      this.audio.stopTrack();
      playBtn.textContent = '▶';
    });
    const vol = document.getElementById('track-volume');
    const fv = this.settings.get('fileVolume');
    vol.value = Number.isFinite(fv) ? fv : 1;
    vol.addEventListener('input', () => this.settings.set('fileVolume', parseFloat(vol.value)));

    // seek bar: scrub live; pause HUD-driven updates while dragging
    const seek = document.getElementById('track-seek');
    seek.addEventListener('pointerdown', () => { this._seeking = true; });
    window.addEventListener('pointerup', () => { this._seeking = false; });
    seek.addEventListener('input', () => {
      this.audio.seekTrack((seek.value / 1000) * this.audio.trackDuration);
    });
    document.getElementById('panel-toggle').addEventListener('click', () => {
      document.getElementById('control-panel').classList.toggle('collapsed');
    });
    this.settings.subscribe('showFps', (v) => {
      document.getElementById('hud').classList.toggle('hidden', !v || !this.audio.running);
    });
  }

  _updateHudFps() {
    const elFps = document.getElementById('hud-fps');
    const q = this.quality < 0.99 ? ` · q${Math.round(this.quality * 100)}%` : '';
    elFps.textContent = `${Math.round(this.perf.fps)} fps${q}`;
  }

  _updateHudLevel(frame) {
    document.getElementById('hud-level-bar').style.width = `${Math.min(100, frame.energy * 130)}%`;

    if (this.audio.sourceType === 'file') {
      const dur = this.audio.trackDuration;
      const cur = this.audio.trackTime;
      if (!this._seeking && dur > 0) {
        document.getElementById('track-seek').value = Math.round((cur / dur) * 1000);
      }
      const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      document.getElementById('track-time').textContent = `${fmt(cur)} / ${fmt(dur)}`;
    }
  }

  _wireKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.key === ' ') {
        e.preventDefault();
        document.getElementById('control-panel').classList.toggle('collapsed');
      } else if (e.key.toLowerCase() === 'r') {
        this.presets.randomize();
      } else if (e.key.toLowerCase() === 'f') {
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      } else if (e.key >= '1' && e.key <= '9') {
        const idx = parseInt(e.key, 10) - 1;
        if (VISUALIZERS[idx]) this.settings.set('mode', VISUALIZERS[idx].id);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const ids = VISUALIZERS.map((V) => V.id);
        const cur = ids.indexOf(this.settings.get('mode'));
        const next = (cur + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
        this.settings.set('mode', ids[next]);
      }
    });
  }
}

window.addEventListener('DOMContentLoaded', () => { window.spectra = new App(); });
