import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { messageIn, messageOut } from '@/lib/motion';

/** How long each part stays before the next fades in. */
const HOLD_MS = 8400;
/** Room for the longest part on two lines, so nothing below jumps as they change. */
const MIN_HEIGHT = 40;

interface RotatingTipProps {
  /** The message, in the order it is read. */
  parts: readonly string[];
}

/**
 * One message told a part at a time, each crossfading into the next and looping. Only runs
 * while its screen is focused; with Reduce Motion on, the whole message simply sits still.
 */
export function RotatingTip({ parts }: RotatingTipProps) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const whole = parts.join(' ');

  useFocusEffect(
    useCallback(() => {
      if (reduceMotion || parts.length < 2) return;
      const id = setInterval(() => setIndex((i) => (i + 1) % parts.length), HOLD_MS);
      return () => clearInterval(id);
    }, [reduceMotion, parts.length]),
  );

  if (reduceMotion) {
    return <Text className="text-center text-sm italic text-muted">{whole}</Text>;
  }

  return (
    <View accessible accessibilityLabel={whole} className="justify-center" style={{ minHeight: MIN_HEIGHT }}>
      <Animated.View key={index} entering={messageIn} exiting={messageOut} className="absolute inset-x-0">
        <Text className="text-center text-sm italic text-muted">{parts[index % parts.length]}</Text>
      </Animated.View>
    </View>
  );
}
