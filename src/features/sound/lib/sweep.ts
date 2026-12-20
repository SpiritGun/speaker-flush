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

/** The flush's vibration: the gentlest you can still feel for the first quarter… */
export const HAPTIC_FLOOR = 0.12;
export const HAPTIC_QUIET_SHARE = 0.25;
/** …then rising steadily to full strength at the end, from a soft buzz to a hard, crisp one. */
const HAPTIC_SHARPNESS_FROM = 0.2;
const HAPTIC_SHARPNESS_TO = 0.8;

/**
 * Vibration strength (amplitude, 0–1) and sharpness (0–1) at `programSeconds` into the
 * program. Like everything else it follows the program's clock, so a dial-shortened run
 * starts as strong as that point of the minute.
 */
export function flushHapticAt(programSeconds: number): { amplitude: number; sharpness: number } {
  const p = Math.min(1, Math.max(0, programSeconds / FLUSH_TOTAL_SECONDS));
  const rise = p <= HAPTIC_QUIET_SHARE ? 0 : (p - HAPTIC_QUIET_SHARE) / (1 - HAPTIC_QUIET_SHARE);
  return {
    amplitude: HAPTIC_FLOOR + (1 - HAPTIC_FLOOR) * rise,
    sharpness: HAPTIC_SHARPNESS_FROM + (HAPTIC_SHARPNESS_TO - HAPTIC_SHARPNESS_FROM) * rise,
  };
}
