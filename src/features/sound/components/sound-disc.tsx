import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useThemeColor } from 'heroui-native';
import { useEffect } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { cancelAnimation, useSharedValue, withTiming } from 'react-native-reanimated';

import { Pressable } from '@/components/pressable';
import { Fonts } from '@/constants/theme';
import { easings, timing } from '@/lib/motion';

interface SoundDiscProps {
  active: boolean;
  /** Celebrate state: the ring is full and the symbol shows a check. */
  done?: boolean;
  startedAt: number | null;
  stopAt: number | null;
  symbol: SymbolViewProps['name'];
  title: string;
  caption: string;
  accessibilityLabel: string;
  onPress: () => void;
}

const STROKE = 14;
const MAX_SIZE = 300;

export function SoundDisc({
  active,
  done = false,
  startedAt,
  stopAt,
  symbol,
  title,
  caption,
  accessibilityLabel,
  onPress,
}: SoundDiscProps) {
  const accent = useThemeColor('accent');
  const border = useThemeColor('border');
  const { width } = useWindowDimensions();
  const size = Math.min(MAX_SIZE, width - 80);
  const radius = (size - STROKE) / 2;
  const ring = Skia.Path.Make();
  ring.addCircle(size / 2, size / 2, radius);

  const progress = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(progress);
    if (done) {
      progress.set(withTiming(1, timing.enter));
      return;
    }
    if (!active || startedAt === null || stopAt === null) {
      progress.set(withTiming(0, timing.exit));
      return;
    }
    const total = stopAt - startedAt;
    const left = Math.max(0, stopAt - Date.now());
    progress.set(1 - left / total);
    progress.set(withTiming(1, { duration: left, easing: easings.linear }));
  }, [active, done, startedAt, stopAt, progress]);

  const lit = active || done;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="self-center rounded-full"
      style={{ width: size, height: size }}>
      <Canvas style={{ position: 'absolute', width: size, height: size }}>
        <Circle cx={size / 2} cy={size / 2} r={radius - STROKE} color={accent} opacity={lit ? 0.16 : 0.08} />
        <Path path={ring} style="stroke" strokeWidth={STROKE} color={border} />
        <Path
          path={ring}
          style="stroke"
          strokeWidth={STROKE}
          strokeCap="round"
          color={accent}
          start={0}
          end={progress}
          transform={[{ rotate: -Math.PI / 2 }]}
          origin={{ x: size / 2, y: size / 2 }}
        />
      </Canvas>
      <View className="flex-1 items-center justify-center gap-2">
        <SymbolView
          name={symbol}
          size={64}
          tintColor={accent}
          type="hierarchical"
          animationSpec={
            active
              ? { effect: { type: 'pulse' }, repeating: true, variableAnimationSpec: { cumulative: true, dimInactiveLayers: true } }
              : undefined
          }
        />
        <Text className="text-4xl font-black text-foreground" style={{ fontFamily: Fonts?.rounded, fontVariant: ['tabular-nums'] }}>
          {title}
        </Text>
        <Text className="text-sm font-medium text-muted">{caption}</Text>
      </View>
    </Pressable>
  );
}
