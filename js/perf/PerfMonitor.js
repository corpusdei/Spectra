/**
 * PerfMonitor — rolling FPS + adaptive quality scale.
 * quality ∈ [0.35, 1]. Visualizers multiply particle counts etc. by it.
 * Drops quality when fps < 48, recovers slowly when fps > 57.
 */
export class PerfMonitor {
  constructor(settings) {
    this.settings = settings;
    this.fps = 60;
    this.quality = 1;
    this._acc = 0;
    this._frames = 0;
  }

  tick(dt) {
    this._acc += dt;
    this._frames++;
    if (this._acc >= 0.5) {
      this.fps = this._frames / this._acc;
      this._frames = 0;
      this._acc = 0;

      if (this.settings.get('adaptiveQuality')) {
        if (this.fps < 48) this.quality = Math.max(0.35, this.quality - 0.1);
        else if (this.fps > 57) this.quality = Math.min(1, this.quality + 0.04);
      } else {
        this.quality = 1;
      }
      return true; // fps value refreshed
    }
    return false;
  }
}
