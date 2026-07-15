/**
 * Central reactive settings store.
 * Holds all tunable values; UI writes, visualizers/audio read.
 * subscribe(key, fn) — fn(value) on change of that key.
 * subscribe('*', fn) — fn(key, value) on any change.
 */
export const DEFAULTS = {
  // mode
  mode: 'bars',

  // audio reactivity
  sensitivity: 1.0,      // 0.2 .. 3 master gain on FFT values
  smoothing: 0.72,       // 0 .. 0.95 analyser smoothingTimeConstant
  bassReact: 1.0,        // 0 .. 3
  trebleReact: 1.0,      // 0 .. 3
  fileVolume: 1.0,       // 0 .. 1 playback volume for file source (post-analysis)

  // particles
  particleCount: 450,    // 0 .. 2000
  particleSize: 2.5,     // 0.5 .. 10
  particleSpeed: 1.0,    // 0.1 .. 4

  // motion / shape
  waveIntensity: 1.0,    // 0 .. 3
  rotationSpeed: 0.4,    // -2 .. 2
  cameraMovement: 0.5,   // 0 .. 2 (drift/sway amount)

  // look
  glow: 0.6,             // 0 .. 1
  blur: 0.45,            // 0 .. 1 -> motion trail persistence
  palette: 'cyberpunk',
  customColorA: '#6c5ce7',
  customColorB: '#00d2ff',
  background: 'gradient', // none | gradient | stars | aurora
  bgIntensity: 0.5,       // 0 .. 1

  // system
  mirror: true,           // symmetric drawing where a mode supports it
  beatFlash: true,        // subtle flash on detected beat
  adaptiveQuality: true,  // auto-reduce load if fps drops
  showFps: true,
};

export class Settings {
  constructor() {
    this.values = { ...DEFAULTS };
    this._subs = new Map(); // key -> Set<fn>
    this._load();
  }

  get(key) { return this.values[key]; }

  set(key, value, persist = true) {
    if (this.values[key] === value) return;
    this.values[key] = value;
    const subs = this._subs.get(key);
    if (subs) for (const fn of subs) fn(value);
    const all = this._subs.get('*');
    if (all) for (const fn of all) fn(key, value);
    if (persist) this._save();
  }

  /** Apply many values at once (presets / randomize). */
  apply(patch, persist = true) {
    for (const [k, v] of Object.entries(patch)) {
      if (k in this.values) this.set(k, v, false);
    }
    if (persist) this._save();
  }

  reset() { this.apply({ ...DEFAULTS }); }

  subscribe(key, fn) {
    if (!this._subs.has(key)) this._subs.set(key, new Set());
    this._subs.get(key).add(fn);
    return () => this._subs.get(key).delete(fn);
  }

  snapshot() { return { ...this.values }; }

  _save() {
    try { localStorage.setItem('spectra.settings', JSON.stringify(this.values)); }
    catch { /* private mode etc. */ }
  }

  _load() {
    try {
      const raw = localStorage.getItem('spectra.settings');
      if (!raw) return;
      const saved = JSON.parse(raw);
      for (const k of Object.keys(this.values)) {
        if (k in saved) this.values[k] = saved[k];
      }
    } catch { /* corrupt -> defaults */ }
  }
}
