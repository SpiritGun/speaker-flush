import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { useFrameCallback, useReducedMotion, useSharedValue } from 'react-native-reanimated';

/** Reduce Motion keeps ambient effects, slowed to a gentle drift. */
const REDUCED_SCALE = 0.25;
/** Longest frame step, so a hitch never makes an effect jump. */
const MAX_STEP = 0.05;

/**
 * Seconds of ambient animation time, advancing on the UI thread only while the screen is
 * focused (tabs mount eagerly, so off-screen effects would otherwise keep drawing).
 */
export function useFocusedClock() {
  const reduceMotion = useReducedMotion();
  const time = useSharedValue(0);

  const clock = useFrameCallback((frame) => {
    'worklet';
    const step = Math.min(MAX_STEP, (frame.timeSincePreviousFrame ?? 16) / 1000);
    time.set(time.get() + step * (reduceMotion ? REDUCED_SCALE : 1));
  }, false);

  useFocusEffect(
    useCallback(() => {
      clock.setActive(true);
      return () => clock.setActive(false);
    }, [clock]),
  );

  return time;
}
