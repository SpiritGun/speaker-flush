import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { LookName } from '@/constants/theme';
import { zustandStorage } from '@/lib/storage';

interface LookState {
  /** Alpine (white rubber) or Navy. Alpine on first launch; kept between launches. */
  look: LookName;
  setLook: (look: LookName) => void;
}

export const useLookStore = create<LookState>()(
  persist(
    (set) => ({
      look: 'alpine',
      setLook: (look) => set({ look }),
    }),
    {
      name: 'look',
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: (s) => ({ look: s.look }),
    },
  ),
);

export function useLook() {
  return useLookStore((s) => s.look);
}
