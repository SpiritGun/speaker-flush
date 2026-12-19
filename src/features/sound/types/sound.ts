export type NoiseColor = 'white' | 'pink' | 'brown';

export type PlaybackMode = 'idle' | 'eject';

/** What the flush is clearing: shown as water or as sand in the orb. */
export type FlushMaterial = 'moisture' | 'dust';

export interface SoundState {
  flushCount: number;
  lastFlushAt: number | null;
  /** The dial: how many of the program's 60 seconds to run (its last N). */
  flushSeconds: number;
  material: FlushMaterial;

  mode: PlaybackMode;
  /** When the program's second 0 was (or would have been, for a run started by the dial). */
  startedAt: number | null;
  stopAt: number | null;
  /** Set each time a flush finishes on its own, so the screen can celebrate it. */
  clearedAt: number | null;
  errorMessage: string | null;

  setFlushSeconds: (seconds: number) => void;
  /** Switching while a flush runs restarts it, from the dial's start point. */
  setMaterial: (material: FlushMaterial) => void;
  startEject: () => void;
  stop: (immediate?: boolean) => void;
  dismissError: () => void;
}
