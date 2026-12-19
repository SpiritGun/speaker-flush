import '@/global.css';

import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect } from 'react';
import { Appearance, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { SoundErrorAlert } from '@/features/sound/components/sound-error-alert';
import { observePlaybackInterruptions } from '@/features/sound/lib/sound-engine';
import { useSoundStore } from '@/features/sound/store/sound-store';

// Speaker Flush is one screen, and dark only: the rubber, the glowing orb and the plasma
// are designed for the Abyss palette. app.json's userInterfaceStyle sets this natively;
// setting it here too applies it at once, without a native rebuild, and keeps a light-mode
// phone dark. Uniwind's tokens follow it.
if (Platform.OS !== 'web') Appearance.setColorScheme('dark');

export default function RootLayout() {
  // A call, Siri or unplugged headphones stop the flush; it never resumes by itself.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    return observePlaybackInterruptions(() => {
      const state = useSoundStore.getState();
      if (state.mode !== 'idle') state.stop(true);
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <HeroUINativeProvider>
          <ThemeProvider value={DarkTheme}>
            <Stack screenOptions={{ headerShown: false }} />
            <SoundErrorAlert />
          </ThemeProvider>
        </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
