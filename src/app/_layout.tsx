import '@/global.css';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Uniwind } from 'uniwind';

import { Looks, Type, type LookName } from '@/constants/theme';
import { useLook, useLookStore } from '@/features/look/look-store';
import { SoundErrorAlert } from '@/features/sound/components/sound-error-alert';
import { observePlaybackInterruptions } from '@/features/sound/lib/sound-engine';
import { useSoundStore } from '@/features/sound/store/sound-store';

// Held until Tektur is ready, so no text ever flashes in the system font.
void SplashScreen.preventAutoHideAsync();

/**
 * Alpine is the light palette, Navy the dark one, whatever the phone's own setting: the
 * user picks a look in the app. Uniwind's tokens follow, and so does the system chrome
 * (status bar, keyboard), through the native colour scheme.
 */
function applyLook(look: LookName) {
  // Also sets the native colour scheme, which the status bar follows.
  Uniwind.setTheme(Looks[look].scheme);
}

// Before the first frame, so the saved look is the one that appears.
applyLook(useLookStore.getState().look);

export default function RootLayout() {
  const look = useLook();
  const [fontsLoaded, fontError] = useFonts({
    [Type.regular]: require('../../assets/fonts/Tektur-Regular.ttf'),
    [Type.medium]: require('../../assets/fonts/Tektur-Medium.ttf'),
  });
  const ready = fontsLoaded || fontError !== null;

  useEffect(() => applyLook(look), [look]);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  // A call, Siri or unplugged headphones stop the flush; it never resumes by itself.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    return observePlaybackInterruptions(() => {
      const state = useSoundStore.getState();
      if (state.mode !== 'idle') state.stop(true);
    });
  }, []);

  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <HeroUINativeProvider>
        <ThemeProvider value={look === 'navy' ? DarkTheme : DefaultTheme}>
          <Stack screenOptions={{ headerShown: false }} />
          <SoundErrorAlert />
        </ThemeProvider>
      </HeroUINativeProvider>
    </GestureHandlerRootView>
  );
}
