import { Presets } from 'react-native-pulsar';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { maybeAskForRating } from '@/features/sound/lib/rating-prompt';
import {
  playFlush,
  playNoise,
  setVolume as setEngineVolume,
  stopSound,
} from '@/features/sound/lib/sound-engine';
import { FLUSH_DEFAULT_SECONDS, FLUSH_MIN_SECONDS, FLUSH_TOTAL_SECONDS } from '@/features/sound/lib/sweep';
import type { SoundState } from '@/features/sound/types/sound';
import { zustandStorage } from '@/lib/storage';

let stopTimer: ReturnType<typeof setTimeout> | null = null;
let playbackRequest = 0;

function clearStopTimer() {
  if (!stopTimer) return;
  clearTimeout(stopTimer);
  stopTimer = null;
}

function describe(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'The speaker is busy with another app. Close it and try again.';
}

export const useSoundStore = create<SoundState>()(
  persist(
    (set, get) => {
      const reset = (immediate = false) => {
        ++playbackRequest;
        clearStopTimer();
        stopSound(immediate);
        set({ mode: 'idle', startedAt: null, stopAt: null });
      };

      const fail = (request: number, error: unknown) => {
        if (request !== playbackRequest) return;
        reset(true);
        set({ errorMessage: describe(error) });
      };

      const finish = (request: number) => {
        if (request !== playbackRequest) return;
        const { mode, stopAt } = get();
        // Unexpected early endings or interruptions aren't successful flushes.
        const completed = stopAt !== null && Date.now() >= stopAt - 150;
        reset();
        if (mode !== 'eject' || !completed) return;
        set((s) => ({
          clearedAt: Date.now(),
          flushCount: s.flushCount + 1,
          lastFlushAt: Date.now(),
        }));
        Presets.System.notificationSuccess();
        maybeAskForRating(get().flushCount);
      };

      const launch = (mode: 'eject' | 'noise', stopAt: number | null) => {
        const request = ++playbackRequest;
        clearStopTimer();
        const state = get();
        const onEnded = () => finish(request);
        const playback =
          mode === 'eject' && stopAt !== null
            ? playFlush({ volume: 1, stopAt, onEnded })
            : playNoise(state.noise, { volume: state.volume, stopAt, onEnded });
        void playback.then((started) => {
          if (request !== playbackRequest) return;
          if (!started) {
            reset(true);
            return;
          }
          // The volume slider may have moved while the native audio session was activating.
          if (mode === 'noise') setEngineVolume(get().volume);
        }).catch((error) => fail(request, error));
        // The audio graph owns completion. The UI fallback only resets an expired
        // session (even if activation hung); it never credits an unconfirmed flush.
        if (stopAt !== null) {
          stopTimer = setTimeout(() => {
            if (request === playbackRequest) reset(true);
          }, Math.max(0, stopAt - Date.now()) + 1000);
        }
      };

      return {
        frequency: 165,
        ejectSeconds: '30',
        noise: 'pink',
        volume: 0.5,
        sleepMinutes: '0',
        flushCount: 0,
        lastFlushAt: null,
        flushSeconds: FLUSH_DEFAULT_SECONDS,
        material: 'moisture',

        mode: 'idle',
        startedAt: null,
        stopAt: null,
        clearedAt: null,
        errorMessage: null,

        setFrequency: (frequency) => set({ frequency }),
        setEjectSeconds: (ejectSeconds) => set({ ejectSeconds }),
        setNoise: (noise) => {
          if (get().noise === noise) return;
          set({ noise });
          // Cross-fade without resetting the user's existing sleep deadline or ring.
          if (get().mode === 'noise') launch('noise', get().stopAt);
        },
        setVolume: (volume) => {
          set({ volume });
          if (get().mode === 'noise') setEngineVolume(volume);
        },
        setSleepMinutes: (sleepMinutes) => set({ sleepMinutes }),
        setFlushSeconds: (seconds) =>
          set({ flushSeconds: Math.round(Math.min(FLUSH_TOTAL_SECONDS, Math.max(FLUSH_MIN_SECONDS, seconds))) }),
        setMaterial: (material) => {
          if (material === get().material) return;
          set({ material });
          // Switching mid-flush starts it again from the dial's start point.
          if (get().mode === 'eject') get().startEject();
        },

        startEject: () => {
          // The flush program always ends at stopAt; the dial runs its last N seconds.
          // startedAt is when the program's second 0 would have been, so the screen and
          // the orb read the current stage straight from it.
          const seconds = get().flushSeconds;
          const stopAt = Date.now() + seconds * 1000;
          const startedAt = stopAt - FLUSH_TOTAL_SECONDS * 1000;
          set({ mode: 'eject', startedAt, stopAt, clearedAt: null, errorMessage: null });
          launch('eject', stopAt);
        },

        startNoise: () => {
          const minutes = Number(get().sleepMinutes);
          const now = Date.now();
          const stopAt = minutes > 0 ? now + minutes * 60_000 : null;
          set({ mode: 'noise', startedAt: now, stopAt, clearedAt: null, errorMessage: null });
          launch('noise', stopAt);
        },

        stop: reset,

        dismissError: () => set({ errorMessage: null }),
      };
    },
    {
      name: 'sound',
      storage: createJSONStorage(() => zustandStorage),
      partialize: (s) => ({
        frequency: s.frequency,
        ejectSeconds: s.ejectSeconds,
        noise: s.noise,
        volume: s.volume,
        sleepMinutes: s.sleepMinutes,
        flushCount: s.flushCount,
        lastFlushAt: s.lastFlushAt,
        flushSeconds: s.flushSeconds,
        material: s.material,
      }),
    },
  ),
);
