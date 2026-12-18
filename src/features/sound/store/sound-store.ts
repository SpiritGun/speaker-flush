import { Presets } from 'react-native-pulsar';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { maybeAskForRating } from '@/features/sound/lib/rating-prompt';
import {
  playNoise,
  playTone,
  setToneFrequency,
  setVolume as setEngineVolume,
  stopSound,
} from '@/features/sound/lib/sound-engine';
import type { SoundState } from '@/features/sound/types/sound';
import { zustandStorage } from '@/lib/storage';

let stopTimer: ReturnType<typeof setTimeout> | null = null;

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
      const fail = (error: unknown) => {
        clearStopTimer();
        stopSound();
        set({ mode: 'idle', startedAt: null, stopAt: null, errorMessage: describe(error) });
      };

      const scheduleStop = (seconds: number | null, onFinish: () => void) => {
        clearStopTimer();
        if (seconds === null) return;
        stopTimer = setTimeout(onFinish, seconds * 1000);
      };

      return {
        frequency: 165,
        ejectSeconds: '30',
        noise: 'pink',
        volume: 0.5,
        sleepMinutes: '0',
        flushCount: 0,
        lastFlushAt: null,

        mode: 'idle',
        startedAt: null,
        stopAt: null,
        clearedAt: null,
        errorMessage: null,

        setFrequency: (frequency) => {
          set({ frequency });
          if (get().mode === 'eject') setToneFrequency(frequency);
        },
        setEjectSeconds: (ejectSeconds) => set({ ejectSeconds }),
        setNoise: (noise) => {
          set({ noise });
          if (get().mode === 'noise') get().startNoise();
        },
        setVolume: (volume) => {
          set({ volume });
          if (get().mode === 'noise') setEngineVolume(volume);
        },
        setSleepMinutes: (sleepMinutes) => set({ sleepMinutes }),

        startEject: () => {
          const seconds = Number(get().ejectSeconds);
          const now = Date.now();
          set({ mode: 'eject', startedAt: now, stopAt: now + seconds * 1000, errorMessage: null });
          playTone(get().frequency, { volume: 1, duration: seconds }).catch(fail);
          scheduleStop(seconds, () => {
            stopTimer = null;
            stopSound();
            set((s) => ({
              mode: 'idle',
              startedAt: null,
              stopAt: null,
              clearedAt: Date.now(),
              flushCount: s.flushCount + 1,
              lastFlushAt: Date.now(),
            }));
            Presets.System.notificationSuccess();
            maybeAskForRating(get().flushCount);
          });
        },

        startNoise: () => {
          const minutes = Number(get().sleepMinutes);
          const seconds = minutes > 0 ? minutes * 60 : null;
          const now = Date.now();
          set({
            mode: 'noise',
            startedAt: now,
            stopAt: seconds === null ? null : now + seconds * 1000,
            errorMessage: null,
          });
          playNoise(get().noise, { volume: get().volume, duration: seconds }).catch(fail);
          scheduleStop(seconds, () => {
            stopTimer = null;
            stopSound();
            set({ mode: 'idle', startedAt: null, stopAt: null });
          });
        },

        stop: () => {
          clearStopTimer();
          stopSound();
          set({ mode: 'idle', startedAt: null, stopAt: null });
        },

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
      }),
    },
  ),
);
