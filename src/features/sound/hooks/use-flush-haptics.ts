import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { Settings, usePatternComposer, useRealtimeComposer } from 'react-native-pulsar';

import { HAPTIC_BURST_MS, flushHapticAt, hapticBurst } from '@/features/sound/lib/sweep';

/** How often the continuous vibration is updated, and checked that it is still playing. */
const UPDATE_MS = 200;
/** Built once: the native engine keeps it parsed and replays it each second. */
const BURST = hapticBurst();

// Pulsar can mirror haptics as an audible click track in Debug builds. The flush owns the
// speaker, so keep that off.
Settings.enableSound(false);

/**
 * Vibrates for the whole flush, following flushHapticAt(): never below 80%. Through the
 * tone sweep, a deep 80% rumble with a machine-gun rhythm of thumps on it (one native
 * burst of rounds per second, so the rounds keep exact time); through the noise, a crisp
 * 100%.
 *
 * iOS only plays haptics while the app is on screen, may cap one continuous vibration,
 * and lets a notification interrupt it. So every update also restarts it if it has
 * stopped: it comes back as soon as the app does. No permission is involved; the user's
 * Settings › Accessibility › Touch › Vibration switch still turns it off.
 */
export function useFlushHaptics(running: boolean, startedAt: number | null) {
  const composer = useRealtimeComposer();
  const rounds = usePatternComposer(BURST);
  // The composer objects may change between renders; the effect must not restart for that.
  const composerRef = useRef(composer);
  composerRef.current = composer;
  const roundsRef = useRef(rounds);
  roundsRef.current = rounds;

  useEffect(() => {
    if (!running || startedAt === null) return;
    const now = () => flushHapticAt((Date.now() - startedAt) / 1000);
    const update = () => {
      const { amplitude, sharpness } = now();
      composerRef.current.set(amplitude, sharpness, true);
    };
    const fire = () => {
      if (now().rounds) roundsRef.current.play();
    };
    update();
    fire();
    const continuous = setInterval(update, UPDATE_MS);
    const bursts = setInterval(fire, HAPTIC_BURST_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => {
      clearInterval(continuous);
      clearInterval(bursts);
      appState.remove();
      composerRef.current.stop();
      roundsRef.current.stop();
    };
  }, [running, startedAt]);
}
