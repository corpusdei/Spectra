import { cssColorAt, colorAt } from '../config/palettes.js';

/**
 * Base class for all visualizers.
 * Subclasses set static id/label/icon and implement draw(ctx, frame).
 * `app` exposes: settings, width, height (CSS px), quality (0.3..1 adaptive).
 */
export class BaseVisualizer {
  static id = 'base';
  static label = 'Base';
  static icon = '◼';

  constructor(app) {
    this.app = app;
    this.settings = app.settings;
  }

  get W() { return this.app.width; }
  get H() { return this.app.height; }
  get CX() { return this.app.width / 2; }
  get CY() { return this.app.height / 2; }

  /** Palette color as css string. */
  color(t, alpha = 1) {
    return cssColorAt(this.settings.get('palette'), t, this.settings, alpha);
  }

  /** Palette color as [r,g,b]. */
  rgb(t) {
    return colorAt(this.settings.get('palette'), t, this.settings);
  }

  /** shadowBlur value from glow setting; 0 disables (fast path). */
  glowPx(scale = 1) {
    const g = this.settings.get('glow');
    return g < 0.03 ? 0 : g * 28 * scale;
  }

  /** Camera sway offset [dx, dy] from cameraMovement setting. */
  sway(time, amount = 1) {
    const c = this.settings.get('cameraMovement') * amount;
    if (c < 0.01) return [0, 0];
    return [
      Math.sin(time * 0.31) * 18 * c + Math.sin(time * 0.73) * 7 * c,
      Math.cos(time * 0.23) * 14 * c + Math.sin(time * 0.51) * 6 * c,
    ];
  }

  onResize() {}
  onActivate() {}
  /* eslint-disable-next-line no-unused-vars */
  draw(ctx, frame) {}
}
