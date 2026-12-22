import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import ExpelMoistureScreen from '@/app/index';
import type { LookName } from '@/constants/theme';
import { useLookStore } from '@/features/look/look-store';
import { useSoundStore } from '@/features/sound/store/sound-store';

/**
 * Dev-only store screenshot scenes: each one puts the real home screen into a real state.
 * Release builds never show them: outside development the link goes straight home.
 */
interface Scene {
  look: LookName;
  /** The dial: the run is the program's last N seconds. */
  flushSeconds: number;
  /** Start a real flush from the dial position. */
  run?: boolean;
  /** Show the real "Flush completed" moment. */
  completed?: boolean;
  flushCount: number;
}

const SCENES: Record<string, Scene> = {
  'idle-navy': { look: 'navy', flushSeconds: 60, flushCount: 0 },
  'sweep-navy': { look: 'navy', flushSeconds: 50, run: true, flushCount: 0 },
  'noise-navy': { look: 'navy', flushSeconds: 22, run: true, flushCount: 0 },
  'completed-navy': { look: 'navy', flushSeconds: 60, completed: true, flushCount: 1 },
  'dial-navy': { look: 'navy', flushSeconds: 40, flushCount: 1 },
  'idle-alpine': { look: 'alpine', flushSeconds: 60, flushCount: 1 },
};

export default function StoreScene() {
  const { scene } = useLocalSearchParams<{ scene: string }>();
  const setup = SCENES[scene ?? ''];

  useEffect(() => {
    if (!__DEV__ || !setup) return;
    const sound = useSoundStore.getState();
    sound.stop(true);
    useLookStore.getState().setLook(setup.look);
    sound.setFlushSeconds(setup.flushSeconds);
    useSoundStore.setState({
      flushCount: setup.flushCount,
      clearedAt: setup.completed ? Date.now() : null,
    });
    if (setup.run) useSoundStore.getState().startEject();
  }, [setup]);

  if (!__DEV__ || !setup) return <Redirect href="/" />;
  return <ExpelMoistureScreen />;
}
