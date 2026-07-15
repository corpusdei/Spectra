# SPECTRA — Real-Time Audio Visualizer

Professional real-time audio visualizer for the browser. Captures your PC's audio (or mic / audio file / built-in demo synth), runs it through a Monstercat-style spectrum analysis pipeline, and renders 14 visualization modes with a full settings panel. Zero dependencies, vanilla ES modules, Canvas 2D.

## Quick Start

A local web server is required (ES modules + audio capture need `http://localhost`, not `file://`).

**Option A — double-click:** `start-server.bat`

**Option B — manual:**
```
python server.py 8000
# or
npx serve -p 8000
```

> `server.py` disables HTTP caching so a normal reload always runs the current code after an update. Plain `python -m http.server` works too, but may need a hard-refresh (Ctrl+Shift+R) after files change.

Then open **http://localhost:8000** in **Chrome or Edge** and pick an audio source:

| Source | How it works |
|---|---|
| 🖥️ **Capture System Audio** | Uses screen-share picker. Choose **a browser tab** (with "Also share tab audio") or **Entire screen** + check **"Share system audio"**. The mini video track is dropped immediately; only audio is analyzed. |
| 🎤 **Microphone** | Any input device — mic, line-in, or a loopback device like "Stereo Mix" / VB-Cable. |
| 🎵 **Audio File** | Plays an MP3/WAV/OGG/FLAC locally and visualizes it. HUD gains transport controls: pause/resume, stop, seek bar with time display, and a volume slider (volume only affects what you hear — visuals stay at full strength). Output is limiter-protected so loud masters don't clip. |
| 🎹 **Demo Synth** | Built-in generative track (kick/bass/arp/hats) — real audio through the same analysis path, for testing without permissions. |

> System audio capture works in Chrome/Edge on Windows. Firefox/Safari don't expose system audio — use mic, file, or demo there.

## Controls

- **Space** — toggle settings panel · **F** — fullscreen · **R** — randomize · **1–9** — switch mode · **←/→** — cycle modes
- Right panel: mode grid, sensitivity, smoothing, bass/treble reaction, wave intensity, rotation, camera movement, particle count/size/speed, palette + custom colors, glow, motion blur/trails, background effects, mirror, beat flash, presets (built-in + save your own + randomize), adaptive quality. Hover the **ⓘ** next to any setting for an explanation.

## Visualization Modes

FFT Bars · JS Nation · Monstercat · Multi Wave · Siri Wave · Circular · Oscilloscope · Neon Spectrum · 3D Landscape · Galaxy · Kaleidoscope · Pulse Rings · Nebula · DNA Helix

JS Nation and Monstercat are ports of the signature looks from [musicvid.org](https://github.com/AlexVestin/musicvid.org) / [vis.js](https://github.com/caseif/vis.js): JS Nation is a mirrored spectrum blob with colored ghost-echo layers around a beat-pulsing emblem; Monstercat is the classic flat bar row with a rising square-particle field.

## Audio Analysis

All modes are driven by a shared pipeline in `AudioEngine`:

- **Spectrum `bins(n)`** — power-scaled bin mapping over 30 Hz–7 kHz, high-frequency tilt (music rolls off ~-3 dB/oct), neighbor smoothing, exponential expansion to undo the FFT's dB compression (so only real peaks stand tall and a kick's broadband bleed doesn't move every bar), ~60 ms attack + gravity fall per bin.
- **Band dynamics `bass/mid/treble/energy`** — per-band auto-gain against the band's own recent range: a kick on top of a constant bassline swings 0→1 instead of barely moving. Raw loudness is separately available as `bassLvl/midLvl/trebLvl`.
- **Beat detection** — spectral flux on the low band (reacts to kick *attacks*, so it still fires when a sustained bassline keeps levels high), adaptive threshold + refractory period.
- Two analysers: a near-unsmoothed one feeds all spectrum analysis; a separate one supplies the raw waveform for scope-style modes. Beats also drive a global bass camera shake (scaled by Camera Movement).

## Architecture

```
index.html
css/style.css                  dark theme, panel, HUD transport, tooltips
server.py                      dev server (caching disabled)
js/
  main.js                      app bootstrap, render loop, HUD + transport,
                               camera shake, hotkeys
  audio/AudioEngine.js         capture (system/mic/file/demo), spectrum
                               pipeline, band dynamics, beat detection,
                               volume/limiter chain
  config/Settings.js           reactive settings store (localStorage persisted)
  config/palettes.js           color palettes + interpolation
  render/Background.js         gradient / starfield / aurora layers
  perf/PerfMonitor.js          FPS tracking + adaptive quality scaling
  presets/PresetManager.js     built-in & user presets, randomizer
  ui/ControlPanel.js           schema-driven settings panel + info tooltips
  visualizers/
    BaseVisualizer.js          shared helpers (palette, glow, camera sway)
    index.js                   registry — add new modes here
    *.js                       one class per mode
```

**Adding a visualizer:** subclass `BaseVisualizer`, set static `id/label/icon`, implement `draw(ctx, frame)`, add one import in `visualizers/index.js`. `frame` gives you `wave`, `bins(n)`, `bass`, `mid`, `treble`, `bassLvl`, `midLvl`, `trebLvl`, `energy`, `beat`, `time`, `dt`.

## Performance

- Single Canvas 2D context, `alpha: false`, DPR capped at 2.
- Trails via translucent clear (no per-frame full-canvas filters).
- Adaptive quality: if FPS drops below ~48, particle budgets and ghost layers scale down automatically (HUD shows `q%`), recovering when headroom returns.
- No timers, no fake motion — everything on screen derives from live FFT/waveform data.

## License

[LGPL-2.1](LICENSE). The JS Nation and Monstercat modes and the spectrum pipeline are ported from [musicvid.org](https://github.com/AlexVestin/musicvid.org) and [vis.js](https://github.com/caseif/vis.js), both LGPL-2.1 — this project keeps the same license.
