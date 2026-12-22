import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { Settings, usePatternComposer, useRealtimeComposer } from 'react-native-pulsar';

import { HAPTIC_BURST_MS, flushHapticAt, hapticBurst } from '@/features/sound/lib/sweep';

/** How often the continuous vibration is updated, and checked that it is still playing. */
const UPDATE_MS = 200;
/**
 * Core Haptics caps one continuous vibration at 30 seconds: Pulsar's realtime player is one
 * such event, so left alone it falls silent 30 s after it starts, while Pulsar still
 * thinks it is playing (and so never restarts it). It is restarted well before that.
 */
const CONTINUOUS_RESTART_MS = 20_000;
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
 * iOS only plays haptics while the app is on screen, caps one continuous vibration at 30
 * seconds, and lets a notification interrupt it. So the continuous vibration is renewed
 * every 20 s and whenever the app comes back to the screen. No permission is involved;
 * the user's Settings › Accessibility › Touch › Vibration switch still turns it off.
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
    let startedVibration = 0;
    const update = (restart = false) => {
      const { amplitude, sharpness } = now();
      // A fresh continuous event before the 30 s cap runs out (or after the app comes
      // back): stop, then start again at once, so there is no gap you can feel.
      if (restart || Date.now() - startedVibration >= CONTINUOUS_RESTART_MS) {
        composerRef.current.stop();
        startedVibration = Date.now();
      }
      composerRef.current.set(amplitude, sharpness, true);
    };
    const fire = () => {
      if (now().rounds) roundsRef.current.play();
    };
    update(true);
    fire();
    const continuous = setInterval(() => update(), UPDATE_MS);
    const bursts = setInterval(fire, HAPTIC_BURST_MS);
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') update(true);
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
