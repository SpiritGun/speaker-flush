import type { NoiseColor } from '@/features/sound/types/sound';

/**
 * The flush program, fixed at one minute:
 *   0–30 s   a sine sweep from 100 to 500 Hz, linear, so every 100 Hz band gets equal time;
 *   30–60 s  the exhaust: pink, then brown, then white noise, ten seconds each.
 */
export const SWEEP_FROM_HZ = 100;
export const SWEEP_TO_HZ = 500;
export const FLUSH_SWEEP_SECONDS = 30;
export const FLUSH_NOISES: readonly NoiseColor[] = ['pink', 'brown', 'white'];
export const FLUSH_NOISE_SECONDS = 10;
export const FLUSH_TOTAL_SECONDS = FLUSH_SWEEP_SECONDS + FLUSH_NOISES.length * FLUSH_NOISE_SECONDS;

/** The dial runs the program's last N seconds; by default, all of it. */
export const FLUSH_MIN_SECONDS = 1;
export const FLUSH_DEFAULT_SECONDS = FLUSH_TOTAL_SECONDS;

/** Seconds into the program a run starts at, when the dial is set to `seconds`. */
export function flushOffset(seconds: number): number {
  return FLUSH_TOTAL_SECONDS - Math.min(FLUSH_TOTAL_SECONDS, Math.max(FLUSH_MIN_SECONDS, seconds));
}

/** The sweep's frequency `programSeconds` into the program (500 Hz once it has ended). */
export function sweepHzAt(programSeconds: number): number {
  const t = Math.min(1, Math.max(0, programSeconds / FLUSH_SWEEP_SECONDS));
  return SWEEP_FROM_HZ + (SWEEP_TO_HZ - SWEEP_FROM_HZ) * t;
}

export type FlushPhase =
  | { kind: 'sweep'; hz: number }
  | { kind: 'exhaust'; noise: NoiseColor; index: number };

/** Where the program is, `elapsedSeconds` after it started. */
export function flushPhase(elapsedSeconds: number): FlushPhase {
  if (elapsedSeconds < FLUSH_SWEEP_SECONDS) {
    return { kind: 'sweep', hz: sweepHzAt(elapsedSeconds) };
  }
  const index = Math.min(
    FLUSH_NOISES.length - 1,
    Math.floor((elapsedSeconds - FLUSH_SWEEP_SECONDS) / FLUSH_NOISE_SECONDS),
  );
  return { kind: 'exhaust', noise: FLUSH_NOISES[index], index };
}

/**
 * The flush's vibration never drops below 80%. Through the tone sweep it holds a deep 80%
 * rumble with a machine-gun rhythm of heavy thumps riding on it; for the noise it is a
 * crisp, full-strength 100%.
 */
export const HAPTIC_SWEEP_LEVEL = 0.8;
export const HAPTIC_NOISE_LEVEL = 1;
const HAPTIC_SWEEP_SHARPNESS = 0.3;
const HAPTIC_NOISE_SHARPNESS = 0.7;
/** The thumps: rounds a second, how hard, and how deep (low sharpness is a thud, not a tick). */
export const HAPTIC_ROUNDS_PER_SECOND = 10;
const HAPTIC_ROUND_STRENGTH = 1;
const HAPTIC_ROUND_SHARPNESS = 0.4;
/** One burst of rounds is played at a time, each second, by the native haptic engine. */
export const HAPTIC_BURST_MS = 1000;

/**
 * The continuous vibration (amplitude and sharpness, 0–1) at `programSeconds` into the
 * program, and whether the thumps ride on it. Like everything else it follows the program's
 * clock, so a dial-shortened run starts in whichever half that point of the minute is in.
 */
export function flushHapticAt(programSeconds: number): { amplitude: number; sharpness: number; rounds: boolean } {
  const sweeping = programSeconds < FLUSH_SWEEP_SECONDS;
  return sweeping
    ? { amplitude: HAPTIC_SWEEP_LEVEL, sharpness: HAPTIC_SWEEP_SHARPNESS, rounds: true }
    : { amplitude: HAPTIC_NOISE_LEVEL, sharpness: HAPTIC_NOISE_SHARPNESS, rounds: false };
}

/** One second of rounds, evenly spaced, as a haptic pattern (times in milliseconds). */
export function hapticBurst() {
  const gap = HAPTIC_BURST_MS / HAPTIC_ROUNDS_PER_SECOND;
  return {
    discretePattern: Array.from({ length: HAPTIC_ROUNDS_PER_SECOND }, (_, i) => ({
      time: i * gap,
      amplitude: HAPTIC_ROUND_STRENGTH,
      frequency: HAPTIC_ROUND_SHARPNESS,
    })),
    continuousPattern: { amplitude: [], frequency: [] },
  };
}
