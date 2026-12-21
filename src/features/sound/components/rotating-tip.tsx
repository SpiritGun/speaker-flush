import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { Type } from '@/constants/theme';
import { messageIn, messageOut } from '@/lib/motion';

/** How long each part stays before the next fades in. */
const HOLD_MS = 8400;
/** Room for the longest part on two lines, so nothing below jumps as they change. */
const MIN_HEIGHT = 44;
/**
 * 15 pt Tektur with more contrast than a muted caption. Tektur has no italic, so the line
 * leans by itself: the same slant an italic would give it.
 */
const TIP_TEXT = {
  fontFamily: Type.regular,
  fontSize: 15,
  lineHeight: 21,
  letterSpacing: 0.3,
  transform: [{ skewX: '-8deg' }],
} as const;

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
    return <Text className="text-center text-foreground/70" style={TIP_TEXT}>
        {whole}
      </Text>;
  }

  return (
    <View accessible accessibilityLabel={whole} className="justify-center" style={{ minHeight: MIN_HEIGHT }}>
      <Animated.View key={index} entering={messageIn} exiting={messageOut} className="absolute inset-x-0">
        <Text className="text-center text-foreground/70" style={TIP_TEXT}>
          {parts[index % parts.length]}
        </Text>
      </Animated.View>
    </View>
  );
}
