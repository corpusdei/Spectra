/**
 * Color palettes. Each palette = ordered gradient stops (hex).
 * colorAt(palette, t) interpolates t ∈ [0,1] across the stops -> [r,g,b].
 * 'rainbow' is procedural (HSL sweep); 'custom' reads the two user colors.
 */
export const PALETTES = {
  cyberpunk: { label: 'Cyberpunk', stops: ['#6c5ce7', '#a55eea', '#fd79a8', '#00d2ff'] },
  neon:      { label: 'Neon',      stops: ['#39ff14', '#00ffff', '#ff00ff', '#ffff00'] },
  sunset:    { label: 'Sunset',    stops: ['#ff512f', '#f09819', '#ffd200', '#ff2e63'] },
  ocean:     { label: 'Ocean',     stops: ['#0f2027', '#2c5364', '#00b4db', '#8fe3f0'] },
  fire:      { label: 'Fire',      stops: ['#3d0000', '#ff1e00', '#ff8c00', '#ffe600'] },
  ice:       { label: 'Ice',       stops: ['#1a2980', '#26d0ce', '#a8ffff', '#ffffff'] },
  vapor:     { label: 'Vaporwave', stops: ['#ff71ce', '#b967ff', '#01cdfe', '#05ffa1'] },
  mono:      { label: 'Monochrome',stops: ['#222933', '#5c6b80', '#aebccf', '#ffffff'] },
  rainbow:   { label: 'Rainbow',   stops: null }, // procedural
  custom:    { label: 'Custom',    stops: null }, // user colors
};

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerp(a, b, t) { return a + (b - a) * t; }

function hslToRgb(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}

/**
 * @param {string} name palette key
 * @param {number} t 0..1 position
 * @param {object} settings Settings instance (for custom colors)
 * @returns {[number,number,number]}
 */
export function colorAt(name, t, settings) {
  t = Math.max(0, Math.min(1, t));
  if (name === 'rainbow') return hslToRgb(t * 0.83, 1, 0.55);
  let stops;
  if (name === 'custom') {
    stops = [settings.get('customColorA'), settings.get('customColorB')].map(hexToRgb);
  } else {
    const p = PALETTES[name] || PALETTES.cyberpunk;
    stops = p.stops.map(hexToRgb);
  }
  const seg = t * (stops.length - 1);
  const i = Math.min(Math.floor(seg), stops.length - 2);
  const f = seg - i;
  const [a, b] = [stops[i], stops[i + 1]];
  return [Math.round(lerp(a[0], b[0], f)), Math.round(lerp(a[1], b[1], f)), Math.round(lerp(a[2], b[2], f))];
}

export function cssColorAt(name, t, settings, alpha = 1) {
  const [r, g, b] = colorAt(name, t, settings);
  return `rgba(${r},${g},${b},${alpha})`;
}
