/**
 * Visualizer registry. Add a new mode = write a class + one import line here.
 */
import { BarsVisualizer } from './BarsVisualizer.js';
import { JsNationVisualizer } from './JsNationVisualizer.js';
import { MonsterVisualizer } from './MonsterVisualizer.js';
import { MultiWaveVisualizer } from './MultiWaveVisualizer.js';
import { SiriWaveVisualizer } from './SiriWaveVisualizer.js';
import { CircularVisualizer } from './CircularVisualizer.js';
import { OscilloscopeVisualizer } from './OscilloscopeVisualizer.js';
import { NeonSpectrumVisualizer } from './NeonSpectrumVisualizer.js';
import { LandscapeVisualizer } from './LandscapeVisualizer.js';
import { GalaxyVisualizer } from './GalaxyVisualizer.js';
import { KaleidoscopeVisualizer } from './KaleidoscopeVisualizer.js';
import { RingsVisualizer } from './RingsVisualizer.js';
import { NebulaVisualizer } from './NebulaVisualizer.js';
import { DnaVisualizer } from './DnaVisualizer.js';

export const VISUALIZERS = [
  BarsVisualizer,
  JsNationVisualizer,
  MonsterVisualizer,
  MultiWaveVisualizer,
  SiriWaveVisualizer,
  CircularVisualizer,
  OscilloscopeVisualizer,
  NeonSpectrumVisualizer,
  LandscapeVisualizer,
  GalaxyVisualizer,
  KaleidoscopeVisualizer,
  RingsVisualizer,
  NebulaVisualizer,
  DnaVisualizer,
];

export function getVisualizerById(id) {
  return VISUALIZERS.find((V) => V.id === id) || VISUALIZERS[0];
}
