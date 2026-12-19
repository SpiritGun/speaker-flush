import '@/global.css';

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { HeroUINativeProvider } from 'heroui-native';
import { useEffect } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';

import { ThemeSwitchHost } from '@/components/theme-switch-host';
import { SoundErrorAlert } from '@/features/sound/components/sound-error-alert';
import { observePlaybackInterruptions } from '@/features/sound/lib/sound-engine';
import { useSoundStore } from '@/features/sound/store/sound-store';
// Color scheme is driven by app.json `userInterfaceStyle` (automatic / light / dark) —
// set by the design system at lock time. Uniwind follows the system color scheme by
// default (adaptive themes), so the HeroUI/Uniwind design tokens switch light/dark on
// their own; we only mirror it into React Navigation's theme here.
//
// KeyboardProvider (react-native-keyboard-controller) is mounted once at the root so any
// screen can use KeyboardAwareScrollView / keyboard hooks for proper form handling — this
// is the keyboard library the design system mandates over RN's KeyboardAvoidingView. It is
// pre-baked into the scaffold (along with MMKV for persistence and Skia for charts) so the
// native module set is fixed up front and screen work hot-reloads without a native rebuild.
// Speaker Flush is dark only: the rubber, the glowing orb and the plasma are designed for
// the Abyss palette. app.json's userInterfaceStyle sets this natively; setting it here too
// applies it at once, without a native rebuild, and keeps a light-mode phone dark.
if (Platform.OS !== 'web') Appearance.setColorScheme('dark');

export default function RootLayout() {
  const colorScheme = useColorScheme();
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
          <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            {/* ThemeSwitchHost is always mounted (zero cost when unused) so any theme
                toggle switches via useThemeSwitch() and the circular reveal plays. */}
            <ThemeSwitchHost>
              <Stack screenOptions={{ headerShown: false }} />
              <SoundErrorAlert />
            </ThemeSwitchHost>
          </ThemeProvider>
        </HeroUINativeProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
