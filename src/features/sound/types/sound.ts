export type NoiseColor = 'white' | 'pink' | 'brown';

export type PlaybackMode = 'idle' | 'eject' | 'noise';

export type EjectSeconds = '15' | '30' | '60';

export type SleepMinutes = '0' | '15' | '30' | '60';

export interface SoundState {
  frequency: number;
  ejectSeconds: EjectSeconds;
  noise: NoiseColor;
  volume: number;
  sleepMinutes: SleepMinutes;
  flushCount: number;
  lastFlushAt: number | null;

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
  startEject: () => void;
  startNoise: () => void;
  stop: (immediate?: boolean) => void;
  dismissError: () => void;
}
