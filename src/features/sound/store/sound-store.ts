import { Presets } from 'react-native-pulsar';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { maybeAskForRating } from '@/features/sound/lib/rating-prompt';
import { playFinishTap, playFlush, stopSound } from '@/features/sound/lib/sound-engine';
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

/** What is kept between launches. */
type Persisted = Pick<SoundState, 'flushCount' | 'lastFlushAt' | 'flushSeconds'>;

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
        const { stopAt } = get();
        // Unexpected early endings or interruptions aren't successful flushes.
        const completed = stopAt !== null && Date.now() >= stopAt - 150;
        // The finish tap starts before the reset, so the session is held open while it sounds.
        if (completed) playFinishTap();
        reset();
        if (!completed) return;
        set((s) => ({
          clearedAt: Date.now(),
          flushCount: s.flushCount + 1,
          lastFlushAt: Date.now(),
        }));
        // One firm thump, landing with the finish tap.
        Presets.System.impactHeavy();
        maybeAskForRating(get().flushCount);
      };

      const launch = (stopAt: number) => {
        const request = ++playbackRequest;
        clearStopTimer();
        void playFlush({ volume: 1, stopAt, onEnded: () => finish(request) })
          .then((started) => {
            if (request === playbackRequest && !started) reset(true);
          })
          .catch((error) => fail(request, error));
        // The audio graph owns completion. The UI fallback only resets an expired
        // session (even if activation hung); it never credits an unconfirmed flush.
        stopTimer = setTimeout(
          () => {
            if (request === playbackRequest) reset(true);
          },
          Math.max(0, stopAt - Date.now()) + 1000,
        );
      };

      return {
        flushCount: 0,
        lastFlushAt: null,
        flushSeconds: FLUSH_DEFAULT_SECONDS,

        mode: 'idle',
        startedAt: null,
        stopAt: null,
        clearedAt: null,
        errorMessage: null,

        // Turning the dial ends the "Flush completed" moment at once, so the ring shows the
        // run being set (not the finished, fully lit ring) from the very first tick.
        setFlushSeconds: (seconds) =>
          set({
            flushSeconds: Math.round(Math.min(FLUSH_TOTAL_SECONDS, Math.max(FLUSH_MIN_SECONDS, seconds))),
            clearedAt: null,
          }),

        startEject: () => {
          // The flush program always ends at stopAt; the dial runs its last N seconds.
          // startedAt is when the program's second 0 would have been, so the screen and
          // the orb read the current stage straight from it.
          const stopAt = Date.now() + get().flushSeconds * 1000;
          const startedAt = stopAt - FLUSH_TOTAL_SECONDS * 1000;
          set({ mode: 'eject', startedAt, stopAt, clearedAt: null, errorMessage: null });
          launch(stopAt);
        },

        stop: reset,

        dismissError: () => set({ errorMessage: null }),
      };
    },
    {
      name: 'sound',
      version: 3,
      storage: createJSONStorage(() => zustandStorage),
      partialize: (s): Persisted => ({
        flushCount: s.flushCount,
        lastFlushAt: s.lastFlushAt,
        flushSeconds: s.flushSeconds,
      }),
      // Earlier versions also kept the frequency slider, durations, noise, sleep timer and
      // moisture/dust choice. Keep the flush history and the dial, drop the rest.
      migrate: (stored) => {
        const old = (stored ?? {}) as Partial<Persisted>;
        return {
          flushCount: typeof old.flushCount === 'number' ? old.flushCount : 0,
          lastFlushAt: typeof old.lastFlushAt === 'number' ? old.lastFlushAt : null,
          flushSeconds: typeof old.flushSeconds === 'number' ? old.flushSeconds : FLUSH_DEFAULT_SECONDS,
        } as SoundState;
      },
    },
  ),
);
