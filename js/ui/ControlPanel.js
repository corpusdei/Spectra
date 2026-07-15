import { VISUALIZERS } from '../visualizers/index.js';
import { PALETTES } from '../config/palettes.js';

/**
 * ControlPanel — builds the entire right-side settings UI from a schema.
 * Two-way bound to the Settings store (sliders write, presets update sliders).
 */
export class ControlPanel {
  constructor(root, settings, presets, app) {
    this.root = root;
    this.settings = settings;
    this.presets = presets;
    this.app = app;
    this._inputs = new Map(); // key -> update fn
    this._build();

    // keep UI in sync when settings change from elsewhere (presets, randomize)
    settings.subscribe('*', (key) => {
      const upd = this._inputs.get(key);
      if (upd) upd();
    });
  }

  /* ---------------- schema ---------------- */

  _schema() {
    return [
      {
        title: 'Visualizer', open: true, rows: [
          { type: 'modes' },
        ],
      },
      {
        title: 'Audio Reactivity', open: true, rows: [
          { type: 'slider', key: 'sensitivity', label: 'Sensitivity', min: 0.2, max: 3, step: 0.05,
            info: 'Master input gain — how strongly the music drives all visuals. Raise for quiet recordings.' },
          { type: 'slider', key: 'smoothing', label: 'Smoothing', min: 0, max: 0.95, step: 0.01,
            info: 'Softens spectrum motion over time. Low = twitchy and instant, high = slow and floaty.' },
          { type: 'slider', key: 'bassReact', label: 'Bass Reaction', min: 0, max: 3, step: 0.05,
            info: 'Multiplies the bass signal that drives pulses, bounces and camera shake.' },
          { type: 'slider', key: 'trebleReact', label: 'Treble Reaction', min: 0, max: 3, step: 0.05,
            info: 'Multiplies the treble signal — sparkles, hi-hat accents, high-frequency effects.' },
        ],
      },
      {
        title: 'Motion', open: true, rows: [
          { type: 'slider', key: 'waveIntensity', label: 'Wave Intensity', min: 0, max: 3, step: 0.05,
            info: 'Overall height / size of spectrum shapes, bars and waves.' },
          { type: 'slider', key: 'rotationSpeed', label: 'Rotation Speed', min: -2, max: 2, step: 0.05,
            info: 'Spin speed of rotating modes (Circular, Galaxy, DNA…). Negative reverses direction.' },
          { type: 'slider', key: 'cameraMovement', label: 'Camera Movement', min: 0, max: 2, step: 0.05,
            info: 'Slow camera drift plus bass-driven screen shake. 0 = perfectly still.' },
        ],
      },
      {
        title: 'Particles', open: false, rows: [
          { type: 'slider', key: 'particleCount', label: 'Particle Count', min: 0, max: 2000, step: 10, fmt: (v) => v.toFixed(0),
            info: 'How many particles modes like Monstercat, Galaxy and Nebula may use. High values cost FPS.' },
          { type: 'slider', key: 'particleSize', label: 'Particle Size', min: 0.5, max: 10, step: 0.1,
            info: 'Base size of particles and dots.' },
          { type: 'slider', key: 'particleSpeed', label: 'Particle Speed', min: 0.1, max: 4, step: 0.05,
            info: 'How fast particles travel; music energy speeds them up on top of this.' },
        ],
      },
      {
        title: 'Appearance', open: false, rows: [
          {
            type: 'select', key: 'palette', label: 'Color Palette',
            options: Object.entries(PALETTES).map(([k, p]) => [k, p.label]),
            info: 'Color theme used by all modes. "Custom" uses the two colors below.',
          },
          { type: 'colors', keys: ['customColorA', 'customColorB'], label: 'Custom Colors',
            info: 'Your own two-color gradient — picking a color switches the palette to Custom.' },
          { type: 'slider', key: 'glow', label: 'Glow Intensity', min: 0, max: 1, step: 0.02,
            info: 'Neon glow around lines and shapes. Strong glow costs FPS on weaker GPUs.' },
          { type: 'slider', key: 'blur', label: 'Motion Blur / Trails', min: 0, max: 1, step: 0.02,
            info: 'How long previous frames linger — light echo trails behind moving shapes.' },
          {
            type: 'select', key: 'background', label: 'Background',
            options: [['none', 'None'], ['gradient', 'Gradient'], ['stars', 'Starfield'], ['aurora', 'Aurora']],
            info: 'Ambient backdrop behind the visualizer; it breathes with the music too.',
          },
          { type: 'slider', key: 'bgIntensity', label: 'Background Intensity', min: 0, max: 1, step: 0.02,
            info: 'Brightness of the backdrop. Keep low so the visualizer stays the star.' },
          { type: 'toggle', key: 'mirror', label: 'Mirror / Symmetry',
            info: 'Draw symmetric halves in modes that support it (e.g. Circular).' },
          { type: 'toggle', key: 'beatFlash', label: 'Beat Flash',
            info: 'Brief white flash across the screen on every detected beat.' },
        ],
      },
      {
        title: 'Presets', open: false, rows: [
          { type: 'presets' },
        ],
      },
      {
        title: 'System', open: false, rows: [
          { type: 'toggle', key: 'adaptiveQuality', label: 'Adaptive Quality',
            info: 'Automatically lowers detail (particles, layers) when the frame rate drops.' },
          { type: 'toggle', key: 'showFps', label: 'Show HUD',
            info: 'Top-left overlay: FPS, level meter and the track controls.' },
          { type: 'button', label: '⛶ Fullscreen', onClick: () => this._fullscreen() },
          { type: 'button', label: '↺ Reset All Settings', onClick: () => this.settings.reset() },
        ],
      },
    ];
  }

  /* ---------------- build ---------------- */

  _build() {
    this.root.innerHTML = '';

    const header = el('div', 'panel-header');
    header.append(el('div', 'panel-title', 'SETTINGS'));
    const close = el('button', 'panel-close', '✕');
    close.title = 'Collapse panel';
    close.addEventListener('click', () => this.root.classList.add('collapsed'));
    header.append(close);
    this.root.append(header);

    for (const section of this._schema()) {
      this.root.append(this._section(section));
    }
  }

  _section({ title, open, rows }) {
    const sec = el('div', 'cp-section' + (open ? ' open' : ''));
    const head = el('button', 'cp-section-head');
    head.append(el('span', '', title), el('span', 'chev', '▶'));
    head.addEventListener('click', () => sec.classList.toggle('open'));
    const body = el('div', 'cp-section-body');
    for (const row of rows) body.append(this._row(row));
    sec.append(head, body);
    return sec;
  }

  _row(row) {
    switch (row.type) {
      case 'slider': return this._slider(row);
      case 'select': return this._select(row);
      case 'toggle': return this._toggle(row);
      case 'colors': return this._colors(row);
      case 'button': return this._button(row);
      case 'modes': return this._modeGrid();
      case 'presets': return this._presets();
      default: return el('div');
    }
  }

  _slider({ key, label, min, max, step, fmt, info }) {
    const wrap = el('div', 'cp-row');
    const lab = el('div', 'cp-label');
    const name = el('span', 'cp-name', label);
    if (info) name.append(infoIcon(info));
    const val = el('span', 'cp-value');
    lab.append(name, val);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = min; input.max = max; input.step = step;

    const format = fmt || ((v) => (+v).toFixed(2));
    const sync = () => {
      input.value = this.settings.get(key);
      val.textContent = format(this.settings.get(key));
    };
    sync();
    input.addEventListener('input', () => {
      this.settings.set(key, parseFloat(input.value));
      val.textContent = format(input.value);
    });
    this._inputs.set(key, sync);

    wrap.append(lab, input);
    return wrap;
  }

  _select({ key, label, options, numeric, info }) {
    const wrap = el('div', 'cp-row');
    const lab = el('div', 'cp-label');
    const name = el('span', 'cp-name', label);
    if (info) name.append(infoIcon(info));
    lab.append(name);
    const sel = document.createElement('select');
    for (const [v, text] of options) {
      const o = document.createElement('option');
      o.value = v; o.textContent = text;
      sel.append(o);
    }
    const sync = () => { sel.value = this.settings.get(key); };
    sync();
    sel.addEventListener('change', () => {
      this.settings.set(key, numeric ? parseInt(sel.value, 10) : sel.value);
    });
    this._inputs.set(key, sync);
    wrap.append(lab, sel);
    return wrap;
  }

  _toggle({ key, label, info }) {
    const wrap = el('label', 'cp-row cp-toggle');
    const lab = el('div', 'cp-label');
    const name = el('span', 'cp-name', label);
    if (info) name.append(infoIcon(info));
    lab.append(name);
    const sw = el('span', 'switch');
    const input = document.createElement('input');
    input.type = 'checkbox';
    const track = el('span', 'track');
    sw.append(input, track);
    const sync = () => { input.checked = !!this.settings.get(key); };
    sync();
    input.addEventListener('change', () => this.settings.set(key, input.checked));
    this._inputs.set(key, sync);
    wrap.append(lab, sw);
    return wrap;
  }

  _colors({ keys, label, info }) {
    const wrap = el('div', 'cp-row');
    const lab = el('div', 'cp-label');
    const name = el('span', 'cp-name', label);
    if (info) name.append(infoIcon(info));
    lab.append(name);
    const box = el('div', 'cp-colors');
    for (const key of keys) {
      const input = document.createElement('input');
      input.type = 'color';
      const sync = () => { input.value = this.settings.get(key); };
      sync();
      input.addEventListener('input', () => {
        this.settings.set(key, input.value);
        this.settings.set('palette', 'custom'); // picking a color switches to custom
      });
      this._inputs.set(key, sync);
      box.append(input);
    }
    wrap.append(lab, box);
    return wrap;
  }

  _button({ label, onClick, accent }) {
    const wrap = el('div', 'cp-row');
    const btn = el('button', 'cp-btn' + (accent ? ' accent' : ''), label);
    btn.addEventListener('click', onClick);
    wrap.append(btn);
    return wrap;
  }

  _modeGrid() {
    const wrap = el('div', 'cp-row');
    const grid = el('div', 'mode-grid');
    const tiles = new Map();
    for (const V of VISUALIZERS) {
      const tile = el('button', 'mode-tile');
      const icon = el('span', 'mode-icon', V.icon);
      tile.append(icon, document.createTextNode(V.label));
      tile.addEventListener('click', () => this.settings.set('mode', V.id));
      tiles.set(V.id, tile);
      grid.append(tile);
    }
    const sync = () => {
      const cur = this.settings.get('mode');
      for (const [id, tile] of tiles) tile.classList.toggle('active', id === cur);
    };
    sync();
    this._inputs.set('mode', sync);
    wrap.append(grid);
    return wrap;
  }

  _presets() {
    const wrap = el('div');

    // randomize / save row
    const actions = el('div', 'cp-row cp-btn-row');
    const randBtn = el('button', 'cp-btn accent', '🎲 Randomize');
    randBtn.addEventListener('click', () => this.presets.randomize());
    const saveBtn = el('button', 'cp-btn', '💾 Save Preset');
    saveBtn.addEventListener('click', () => {
      const name = prompt('Preset name:', `My Preset ${this.presets.userNames().length + 1}`);
      if (name) { this.presets.saveUser(name.trim()); renderUser(); }
    });
    actions.append(randBtn, saveBtn);
    wrap.append(actions);

    // built-in presets
    const biLabel = el('div', 'cp-label');
    biLabel.append(el('span', '', 'Built-in'));
    wrap.append(biLabel);
    for (const name of this.presets.builtinNames()) {
      const row = el('div', 'preset-item');
      const btn = el('button', 'cp-btn', name);
      btn.addEventListener('click', () => this.presets.applyBuiltin(name));
      row.append(btn);
      wrap.append(row);
    }

    // user presets
    const userLabel = el('div', 'cp-label');
    userLabel.style.marginTop = '10px';
    userLabel.append(el('span', '', 'Yours'));
    const userBox = el('div');
    wrap.append(userLabel, userBox);

    const renderUser = () => {
      userBox.innerHTML = '';
      const names = this.presets.userNames();
      if (names.length === 0) {
        const empty = el('div', '', 'No saved presets yet.');
        empty.style.cssText = 'font-size:11.5px;color:var(--text-dim);padding:2px 0 6px;';
        userBox.append(empty);
        return;
      }
      for (const name of names) {
        const row = el('div', 'preset-item');
        const btn = el('button', 'cp-btn', name);
        btn.addEventListener('click', () => this.presets.applyUser(name));
        const del = el('button', 'preset-del', '✕');
        del.title = 'Delete preset';
        del.addEventListener('click', () => { this.presets.deleteUser(name); renderUser(); });
        row.append(btn, del);
        userBox.append(row);
      }
    };
    renderUser();
    return wrap;
  }

  _fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  }
}

function el(tag, cls = '', text = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

/** Small hoverable "i" with a CSS tooltip (see .cp-info in style.css). */
function infoIcon(text) {
  const i = el('span', 'cp-info', 'i');
  i.setAttribute('data-tip', text);
  i.setAttribute('tabindex', '0'); // keyboard-focusable shows tooltip too
  i.addEventListener('click', (e) => e.preventDefault()); // don't toggle switches
  return i;
}
