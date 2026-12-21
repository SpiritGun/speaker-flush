import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useRealtimeComposer } from 'react-native-pulsar';

import { flushHapticAt } from '@/features/sound/lib/sweep';

/** How often the vibration's strength is updated, and checked that it is still playing. */
const UPDATE_MS = 200;

/**
 * Vibrates for the whole flush, following flushHapticAt(): barely there for the first
 * quarter, then building to full strength at the end.
 *
 * iOS only plays haptics while the app is on screen, may cap one continuous vibration,
 * and lets a notification interrupt it. So every update also restarts it if it has
 * stopped: it comes back as soon as the app does. No permission is involved; the user's
 * Settings › Accessibility › Touch › Vibration switch still turns it off.
 */
export function useFlushHaptics(running: boolean, startedAt: number | null) {
  const composer = useRealtimeComposer();
  // The composer object may change between renders; the effect must not restart for that.
  const composerRef = useRef(composer);
  composerRef.current = composer;

  useEffect(() => {
    if (!running || startedAt === null) return;
    const update = () => {
      const { amplitude, sharpness } = flushHapticAt((Date.now() - startedAt) / 1000);
      composerRef.current.set(amplitude, sharpness, true);
    };
    update();
    const id = setInterval(update, UPDATE_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearInterval(id);
      appState.remove();
      composerRef.current.stop();
    };
  }, [running, startedAt]);
}
