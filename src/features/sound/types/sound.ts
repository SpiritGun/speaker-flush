export type NoiseColor = 'white' | 'pink' | 'brown';

export type PlaybackMode = 'idle' | 'eject' | 'noise';

export type EjectSeconds = '15' | '30' | '60';

export type SleepMinutes = '0' | '15' | '30' | '60';

/** What the flush is clearing: shown as water or as sand in the orb. */
export type FlushMaterial = 'moisture' | 'dust';

export interface SoundState {
  frequency: number;
  ejectSeconds: EjectSeconds;
  noise: NoiseColor;
  volume: number;
  sleepMinutes: SleepMinutes;
  flushCount: number;
  lastFlushAt: number | null;
  /** The dial: how many of the program's 60 seconds to run (its last N). */
  flushSeconds: number;
  material: FlushMaterial;

  mode: PlaybackMode;
  startedAt: number | null;
  stopAt: number | null;
  /** Bumped each time a flush finishes on its own, so the screen can celebrate it. */
  clearedAt: number | null;
  errorMessage: string | null;

  setFrequency: (frequency: number) => void;
  setEjectSeconds: (seconds: EjectSeconds) => void;
  setNoise: (noise: NoiseColor) => void;
  setVolume: (volume: number) => void;
  setSleepMinutes: (minutes: SleepMinutes) => void;
  setFlushSeconds: (seconds: number) => void;
  /** Switching while a flush runs restarts it, from the dial's start point. */
  setMaterial: (material: FlushMaterial) => void;
  startEject: () => void;
  startNoise: () => void;
  stop: (immediate?: boolean) => void;
  dismissError: () => void;
}
