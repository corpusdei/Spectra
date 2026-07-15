import { PALETTES } from '../config/palettes.js';
import { VISUALIZERS } from '../visualizers/index.js';

/**
 * PresetManager — built-in looks, user presets (localStorage), randomizer.
 */
export const BUILTIN_PRESETS = {
  'Club Bass': {
    mode: 'monster', palette: 'cyberpunk', sensitivity: 1.3, smoothing: 0.6,
    bassReact: 2.0, trebleReact: 0.8, particleCount: 900, particleSize: 3,
    particleSpeed: 1.6, waveIntensity: 1.4, glow: 0.75, blur: 0.6,
    rotationSpeed: 0.8, cameraMovement: 0.4, background: 'none', beatFlash: true,
  },
  'Chill Ambient': {
    mode: 'nebula', palette: 'ocean', sensitivity: 1.1, smoothing: 0.85,
    bassReact: 0.9, trebleReact: 1.0, particleCount: 600, particleSize: 4,
    particleSpeed: 0.5, waveIntensity: 0.9, glow: 0.5, blur: 0.75,
    rotationSpeed: 0.15, cameraMovement: 1.2, background: 'aurora', bgIntensity: 0.7,
  },
  'Retro Wave': {
    mode: 'landscape', palette: 'vapor', sensitivity: 1.2, smoothing: 0.7,
    bassReact: 1.4, trebleReact: 1.1, waveIntensity: 1.2, glow: 0.65,
    blur: 0.3, particleSpeed: 1.2, cameraMovement: 0.5, background: 'stars', bgIntensity: 0.8,
  },
  'Lab Scope': {
    mode: 'scope', palette: 'ice', sensitivity: 1.0, smoothing: 0.5,
    waveIntensity: 1.3, glow: 0.45, blur: 0.15, cameraMovement: 0,
    background: 'none', rotationSpeed: 0,
  },
  'Hypno Wheel': {
    mode: 'kaleido', palette: 'neon', sensitivity: 1.25, smoothing: 0.68,
    bassReact: 1.6, waveIntensity: 1.5, glow: 0.7, blur: 0.55,
    rotationSpeed: 1.1, particleSpeed: 1.4, cameraMovement: 0.8, background: 'none',
  },
  'Golden Hour': {
    mode: 'siri', palette: 'sunset', sensitivity: 1.15, smoothing: 0.8,
    waveIntensity: 1.6, glow: 0.8, blur: 0.5, cameraMovement: 0.3,
    background: 'gradient', bgIntensity: 0.6,
  },
};

const LS_KEY = 'spectra.userPresets';

export class PresetManager {
  constructor(settings) {
    this.settings = settings;
    this.user = this._load();
  }

  builtinNames() { return Object.keys(BUILTIN_PRESETS); }
  userNames() { return Object.keys(this.user); }

  applyBuiltin(name) {
    const p = BUILTIN_PRESETS[name];
    if (p) this.settings.apply(p);
  }

  applyUser(name) {
    const p = this.user[name];
    if (p) this.settings.apply(p);
  }

  saveUser(name) {
    this.user[name] = this.settings.snapshot();
    this._persist();
  }

  deleteUser(name) {
    delete this.user[name];
    this._persist();
  }

  /** Randomize the creative parameters (keeps audio source + system flags). */
  randomize() {
    const rnd = (a, b) => a + Math.random() * (b - a);
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const paletteKeys = Object.keys(PALETTES).filter((k) => k !== 'custom');
    this.settings.apply({
      mode: pick(VISUALIZERS).id,
      palette: pick(paletteKeys),
      sensitivity: rnd(0.8, 1.6),
      smoothing: rnd(0.55, 0.85),
      bassReact: rnd(0.7, 2.0),
      trebleReact: rnd(0.7, 1.8),
      particleCount: Math.round(rnd(250, 1200)),
      particleSize: rnd(1.5, 5),
      particleSpeed: rnd(0.5, 2.2),
      waveIntensity: rnd(0.7, 1.9),
      glow: rnd(0.3, 0.9),
      blur: rnd(0.1, 0.8),
      rotationSpeed: rnd(-1.4, 1.4),
      cameraMovement: rnd(0, 1.4),
      background: pick(['none', 'gradient', 'stars', 'aurora']),
      bgIntensity: rnd(0.3, 0.9),
      mirror: Math.random() > 0.4,
    });
  }

  _load() {
    try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
    catch { return {}; }
  }

  _persist() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(this.user)); } catch {}
  }
}
