import { Circle, Shader, Skia } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import {
  type SharedValue,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import {
  FLUSH_NOISE_SECONDS,
  FLUSH_NOISES,
  FLUSH_SWEEP_SECONDS,
} from '@/features/sound/lib/sweep';
import { waterShader } from '@/features/sound/lib/water-shader';
import { timing } from '@/lib/motion';

/** Clock speed while idle, and how much faster it runs at full energy. */
const IDLE_SPEED = 0.22;
const PLAY_BOOST = 0.7;
/** Reduce Motion: keep the water, slow it to a gentle drift. */
const REDUCED_SCALE = 0.25;
/** Longest frame step, so a hitch never makes the water jump. */
const MAX_STEP = 0.05;
/** Refill speed after a flush, in full levels per second (evaporating follows the timer). */
const REFILL_RATE = 0.6;
/** Fastest the level may fall, so starting the dial past the sweep drains quickly, not instantly. */
const DRAIN_RATE = 1.5;
/** How quickly the exhaust flame lights and dies, in seconds. */
const FLAME_EASE = 0.35;
/** The last part of each noise stage blends into the next colour. */
const HUE_BLEND = 0.8;

interface WaterOptions {
  cx: number;
  cy: number;
  r: number;
  /** The theme accent; the water is tinted from it. */
  color: string;
  active: boolean;
  /** Timer progress 0…1; the water evaporates as it fills. */
  progress: SharedValue<number>;
  /** Share of the timer by which the water is fully gone (the flush: half, before the exhaust). */
  evaporateBy: number;
  /** The flush program is running: ms timestamp it started, or 0. Drives the exhaust flame. */
  flushStartedAt: SharedValue<number>;
  /** Sand instead of water. */
  dust: boolean;
  /** Last touch point in canvas pixels, and seconds since it landed (reset to 0 on touch). */
  tap: SharedValue<number[]>;
  tapAge: SharedValue<number>;
}

/**
 * The state behind the orb's water: its clock, level, sand, exhaust flame and ripple,
 * as shader uniforms. It evaporates as the timer runs.
 *
 * Call it from the component that owns the <Canvas>, never from inside one: Skia draws a
 * canvas's children with its own renderer, where the app's navigation and theme don't
 * reach. `visible` (the screen is focused) gates the clock, since tabs mount eagerly and
 * an unseen orb should cost nothing; the display link also pauses it in the background.
 */
export function useWaterUniforms(
  { cx, cy, r, color, active, progress, evaporateBy, flushStartedAt, dust, tap, tapAge }: WaterOptions,
  visible: boolean,
) {
  const reduceMotion = useReducedMotion();
  const time = useSharedValue(0);
  const energy = useSharedValue(active ? 1 : 0);
  const level = useSharedValue(1);
  const flame = useSharedValue(0);
  const flameHue = useSharedValue(0);
  const ignite = useSharedValue(99);
  const sand = useSharedValue(dust ? 1 : 0);

  const tide = useMemo(() => {
    const c = Skia.Color(color);
    return [c[0], c[1], c[2], c[3]];
  }, [color]);

  useEffect(() => {
    energy.set(withTiming(active ? 1 : 0, active ? timing.enter : timing.exit));
  }, [active, energy]);

  useEffect(() => {
    sand.set(withTiming(dust ? 1 : 0, timing.move));
  }, [dust, sand]);

  const clock = useFrameCallback((frame) => {
    'worklet';
    const step = Math.min(MAX_STEP, (frame.timeSincePreviousFrame ?? 16) / 1000);
    const scale = reduceMotion ? REDUCED_SCALE : 1;
    time.set(time.get() + step * (IDLE_SPEED + PLAY_BOOST * energy.get()) * scale);
    tapAge.set(tapAge.get() + step);
    // Evaporate in lockstep with the timer; refill gently once it resets.
    const target = 1 - Math.min(1, progress.get() / evaporateBy);
    const now = level.get();
    level.set(target < now ? Math.max(target, now - step * DRAIN_RATE) : Math.min(target, now + step * REFILL_RATE));

    // The exhaust: which noise colour is burning, and how long since it lit.
    const started = flushStartedAt.get();
    const exhaust = started > 0 ? (Date.now() - started) / 1000 - FLUSH_SWEEP_SECONDS : -1;
    const burning = exhaust >= 0;
    flame.set(flame.get() + ((burning ? 1 : 0) - flame.get()) * Math.min(1, step / FLAME_EASE));
    if (burning) {
      const stage = Math.min(FLUSH_NOISES.length - 1, Math.floor(exhaust / FLUSH_NOISE_SECONDS));
      const into = exhaust - stage * FLUSH_NOISE_SECONDS;
      const blend = stage < FLUSH_NOISES.length - 1 ? Math.max(0, (into - (FLUSH_NOISE_SECONDS - HUE_BLEND)) / HUE_BLEND) : 0;
      flameHue.set(stage + blend);
      ignite.set(into);
    }
  }, false);

  useEffect(() => {
    clock.setActive(visible);
  }, [clock, visible]);

  return useDerivedValue(() => ({
    uCenter: [cx, cy],
    uRadius: r,
    uTime: time.get(),
    uEnergy: energy.get(),
    uLevel: level.get(),
    uFlame: flame.get(),
    uFlameHue: flameHue.get(),
    uIgnite: ignite.get(),
    uDust: sand.get(),
    uTide: tide,
    uTap: tap.get(),
    uTapAge: tapAge.get(),
  }));
}

interface WaterFillProps {
  cx: number;
  cy: number;
  r: number;
  uniforms: ReturnType<typeof useWaterUniforms>;
}

/** Draws the orb's water. A plain drawing: safe inside a Skia <Canvas>. */
export function WaterFill({ cx, cy, r, uniforms }: WaterFillProps) {
  return (
    <Circle cx={cx} cy={cy} r={r}>
      <Shader source={waterShader} uniforms={uniforms} />
    </Circle>
  );
}
