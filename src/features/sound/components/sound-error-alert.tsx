import { useEffect } from 'react';
import { Alert } from 'react-native';

import { useSoundStore } from '@/features/sound/store/sound-store';

export function SoundErrorAlert() {
  const errorMessage = useSoundStore((s) => s.errorMessage);
  const dismissError = useSoundStore((s) => s.dismissError);

  useEffect(() => {
    if (errorMessage === null) return;
    Alert.alert("Couldn't play sound", errorMessage, [{ text: 'OK', onPress: dismissError }]);
  }, [errorMessage, dismissError]);

  return null;
}
