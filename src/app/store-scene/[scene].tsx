import { type Href, router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useSoundStore } from '@/features/sound/store/sound-store';
import type { SoundState } from '@/features/sound/types/sound';

// Dev-only screens for App Store screenshots. Each one puts the app in a state
// and hands over to the real tab. The sound itself is never started.
const MINUTE = 60_000;

function sceneState(scene: string | undefined): { state: Partial<SoundState>; href: Href } {
  const now = Date.now();
  const base = { errorMessage: null, clearedAt: null, flushCount: 7, lastFlushAt: now - 12 * MINUTE };
  const idle = { mode: 'idle' as const, startedAt: null, stopAt: null };

  if (scene === 'frequency') {
    return { state: { ...base, ...idle, frequency: 237, ejectSeconds: '30' }, href: '/' };
  }
  if (scene === 'countdown') {
    return {
      state: { ...base, frequency: 165, ejectSeconds: '30', mode: 'eject', startedAt: now - 8_000, stopAt: now + 22_000 },
      href: '/',
    };
  }
  if (scene === 'noise') {
    return { state: { ...base, ...idle, noise: 'pink', volume: 0.6, sleepMinutes: '0' }, href: '/noise' as Href };
  }
  if (scene === 'sleep') {
    return {
      state: {
        ...base,
        noise: 'pink',
        volume: 0.45,
        sleepMinutes: '30',
        mode: 'noise',
        startedAt: now - 1000,
        stopAt: now + 30 * MINUTE,
      },
      href: '/noise' as Href,
    };
  }
  return { state: { ...base, ...idle, frequency: 165, ejectSeconds: '30' }, href: '/' };
}

export default function StoreScene() {
  const { scene } = useLocalSearchParams<{ scene: string }>();

  useEffect(() => {
    if (!__DEV__) {
      router.replace('/');
      return;
    }
    const { state, href } = sceneState(scene);
    useSoundStore.setState(state);
    router.replace(href);
  }, [scene]);

  return <View className="flex-1 bg-background" />;
}
